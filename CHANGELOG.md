# The Corn Game: version log

From v0.128.0 the game has one version number, shown in the browser tab, the
header, the Start Match screen and every match log export. It lives in
`ui-polish.js` (`CORN_GAME_VERSION`). Raise it with each release and add an
entry here, newest first.

Versions before v0.128.0 were numbered per patch file (v0.36 through v0.127),
and their notes are in `docs/`. The entries below cover the online-playtest
releases that led up to the new numbering.

Numbering: the middle number goes up for a release with new features or rule
changes; the last number goes up for fixes only.

## v0.218.0

An iPad held upright, and saves that can move (1 Jan).

- **Upright tablets have a layout of their own.** Held upright, an iPad got the old stacked page: boxes over half the board, and a page that
  scrolled. Now the turn, the action feed and the card preview go across the top, the whole board sits in the middle, and the hand stays open at the
  bottom. It works for 2 to 6 players, in 2D and 3D, and in Harvest Run, puzzles, the guided match and when watching. Turning the iPad switches
  between this and the usual layout in the middle of a match. Tall, narrow windows on a computer get it too.
- **Move your save** (Settings, Your save). Copy your save or save it as a file, then bring it in on another device or in the Home Screen game. It
  first shows what is in the save beside what is here now; nothing changes until "Use this save", and the save it replaced can be put back. The
  online room you are in and how this screen is arranged stay behind. The full screen help on an iPad links to it, and a Home
  Screen game with nothing in it yet offers it on the title.
- Two saves are not added together, and a save is not proof of owning anything: see the note in `save-move.js`.

## v0.217.1

Full screen on iPad (31 Dec).

- **The full screen button no longer downloads the match log.** It counted as a Log button too, on every device, so an iPad put its download
  box on top of the full screen.
- **iPad: full screen without the typing warning.** Safari's own full screen takes quick taps across the board for typing and stops the game with
  a warning, and puts a close button over the corner; a website can't turn either off. The game can now be added to the Home Screen, with its own
  icon, and fills the screen there without them. On an iPad the full screen buttons show how. The browser's full screen is still there to choose,
  and the side panel then starts below its close button. A Home Screen game keeps its own save.
- **Turn box**: online, the panel's edge cut off the Resync button on smaller screens; the buttons now have a row of their own, and Resync is
  readable. On tablets the buttons are bigger and further apart.
- A scrap of an old info box no longer shows between the side panel and the board.

## v0.217.0

Magda moves mountains (31 Dec).

- **Shift**, a third choice for Magda beside Raise and Sunder (once a turn between them, 1 AP, the same reach): a Mountain or Stone Spire slides
  one tile onto open ground, and her own piece on it rides along for no AP. Not with an enemy on it, and not onto Water, a Mana Well, a building,
  a player zone or another piece. You press Shift, then choose the tile. The rock grinds across on both boards, with dust and a sound. The bot uses it.
  In 144 trial games she won 49% of the decided ones with it and 44% without, which is no clear difference.
- The stand-in Units in Saga previews have real pictures and names; they were plain discs.

## v0.216.1

- Magda's new portrait shows everywhere (Cloudflare had kept the old picture at its new address).

## v0.216.0

Premium menu sounds, and Magda the geomancer (31 Dec).

- **Menu sounds**: every button outside the board now has a soft click made of stone, bronze and parchment, with its own sound for the four
  title tiles, gold buttons, tabs, switches, Back, and adding or removing a card. Each faction emblem rings its own note. They follow
  Sound effects and its volume, and have a switch of their own in Settings. `ui-sounds.js`.
- **Magda is a geomancer**: she is now **Magda, Stonecaller**. Terraform is called **Raise**, Level is called **Sunder**, and a Watchtower is a
  **Stone Spire**. Her strike cracks the ground open to the target and rock spires burst up under it, with new sounds. New spire on both
  boards. New portrait, wind-up, strike and casting paintings, with no castles in them; her old clips are off until the new look is animated.
  Her rules and numbers are the same. In the code the old names stay (`Terraform`, `Level`, `towersV197`).
- **Watching a Saga from the deckbuilder**: the Watch button was under all of a card's rule notes, out of sight. It is now on the Saga's tile,
  beside its name in the deck list, and on the picture in the card panel. The preview board fills its window instead of using the cramped
  narrow layout.
- Card panels and the glossary show a keyword's on-screen name everywhere (some showed the code's name).
- The fanfare for a solved puzzle and the guided match plays (it was asked for, but had never been made).

## v0.215.0

A guided first match for new players (31 Dec).

- **Guided first match**: a new player learns by playing a real three-turn match, Darius against Thalassa: moving, a Mana Well, playing a Unit,
  attacking, Shields, a Spell, range and the win. A circle shows the next click, and any card or Unit can still be read at any time.
  New players are offered it on the title screen; it is also at the bottom of the title and in How to play. `first-match.js`.
- `tests/first-match.html` plays it through by itself. Run it after changing Darius, Thalassa, or a card the lesson uses.
- Fix: the instructions of the Puzzles were hidden behind the board.

## v0.214.0

A small lift for the Dwarves, and Tailwinds for Voltaris (30 Dec).

- **Dwarves** (46% over 654 bot games): **Tunnel Fighter** 3/4 (was 3/3) and **Forge Priest** 3/5 (was 2/5). Every Dwarf deck has two of each.
- **Motsognir** (32% over 86 bot games, the weakest Leader): 14 Health (was 12), and his Forge-Aura gives his Units at least Plate (2) (was 1).
  In trials he won 53% of 112 games with both, 45% of 56 with the aura alone and 41% of 56 with the Health alone.
- **Voltaris's deck** had no card that leaves a Tailwind, so his Stormgate was never used in some 700 bot games. In: 2 Scatter and 2 Slipstream Racers.
  Out: Zephyr Matron, Nest Warden, Thunder Aegis and one Copper Sentinel.
- **Stormgate** (Voltaris): his Units can be played on **any** of your Tailwinds, using it up. Before, only on those next to him, which the bot never used:
  he stays behind the front of his own zone, so those tiles gained nothing. Units still wait a turn to attack.

**Balance**: 420 bot games before the Stormgate change, 56 for each Leader (give or take 13 points): 13 of 15 Leaders between 43 and 58%,
Oakheart 62, Motsognir 35. The Dwarf change made no measurable difference (43% against other factions, give or take 8).
With the wider Stormgate, on the same 56 games: Voltaris 55% (54 before), Stormgate used 216 times.
A second round of 238 fresh games on this version (31 Dec): Voltaris 68%, so 62% over 112 games (give or take 9), a little strong.
Over both rounds (84 to 112 games each, give or take 10): Oakheart 65, Voltaris 62, twelve Leaders between 44 and 54%, Motsognir 32 (before his change).

**Speed** (31 Dec). Measured on the same late board (Oakheart against Magda, round 14, 18 Units, 1440 x 900) with nothing else running:

- **Drawing**: a redraw takes 21 ms (was 28), a bot turn of 14 moves draws the board 15 times (was 44) and freezes for 0.4 s in all (was 1.6 to 2.1).
- **Bot**: the same moves for about 29% less work. Live it thinks for a set time, so it now looks at about a fifth more positions and may play slightly better.
- **Pictures**: the title screen fetches 1.0 MB of pictures (was 2.1). What only a match shows comes when a match is chosen.
- **Pause after a bot move**: 0.4 s (was 0.65), longer while a Unit is still walking. `delayMs` in `game.js` is the number to change.
  With all of this the 14-move turn takes 10.6 s (was 14.0).
- **Scripts**: 890 KB to download (was 1,091). The server leaves out comments and indentation; the files here stay readable.

**Fixed**: a replay kept the turns a bot only tried out while it thought (about 290 steps after one bot turn). It now keeps the turns that were played.

**Private notes**: the site served everything in `docs`, balance reports, plans and hand-overs included. Only the 60 pages the game links to are served now.

## v0.213.1

A fix for files that could stay out of date (30 Dec).

- **Harvest Run's draft** explains every keyword a card's text names again. Some players were still getting the draft file from before v0.180: Cloudflare had picked it up from the old server while a deploy was switching over, and kept it.
- **The server** now lets a script be kept for good only under its own content hash. Under any other tag it is checked every time, so an old file can't get stuck like that again.

## v0.213.0

Sehkara's Hydras evolve (30 Dec, the user's idea): Heads that bring abilities, one that grows with your Mana, and one whose Heads you choose. Four new Duneborn cards, painted, in packs, drafts and Harvest Run.

**The cards**
- **Hydra Without End** (X Mana, at least 3): you choose X. It has X Health. X 3: 3 Attack, Heads (1), Cleave. X 6: 4 Attack, Heads (2) and Pierce (1). X 9: 5 Attack, Heads (3) and Rampage. On a Hydra Hatchling it costs 1 less and X counts as 1 more.
- **Venomcoil Hydra** (3 Mana, 2/5, Heads (1)): its 2nd Head brings Poison (1), its 3rd Burrow and Tunnel.
- **Harvest Hydra** (5 Mana, 3/6, Heads (2), Cleave): its 3rd Head brings Armour (1).
- **Changing Hydra** (4 Mana, 3/5, Heads (1)): before you play it you choose what its 2nd and 3rd Heads bring: Cleave, Pierce (1), Poison (1), Armour (1), or Burrow and Tunnel. Your opponent sees the choice.
- **Evolves** is the keyword for this. A Head taken over from a Hydra Hatchling counts, so one can evolve the moment it is played.

**On screen**
- Choosing Heads: five painted Heads; a click only shows what one does, buttons make it the 2nd or 3rd, the two can be swapped, and nothing is played or paid before "Play it". Back keeps the card.
- The X box works for a Unit: it says what you would get in your zone and on a Hatchling, and what the next step adds. With a Hatchling out, X can be 2, and then only Hatchlings light up.
- The card previews list the Heads a Hydra has grown and the ones to come, for both players.

**Moult** no longer gives Haste (the user, 30 Dec): a Hydra grown out of a Hatchling arrives like any Unit you play, so it can move but not attack until your next turn. A Hydra with Haste of its own still attacks at once. The rest stays: 1 less Mana, +1 Attack, and it keeps what was on the Hatchling. The WAITS tag on the board is gone, since every Moult waits.

**Sehkara's deck** takes two of each new Hydra. Out go Hydra Hunter, Twin-Headed Hydra and Three-Headed Hydra (2 each), Fanged Bridle and Saltpan Scorpion.

**Balance**: Sehkara wins 55% (28-22-6, 56 games, give or take 12), 4 games against each other Leader, Leader kills only. Before the new Hydras she won 53%. With them and the old Moult she won 63% of 168 games; one Health less on Hydra Without End (62%) and one copy of each instead of two (65%) didn't change that, so the deck went back to two of each and Moult lost its Haste. On the same 56 games that is 62% to 55%, a change of 6 points, give or take 13. The trial version of the Hydras won 71%.

## v0.212.0

Karzul melts armour, Ondine becomes a duelist, and four Sagas are easier to use (30 Dec). All of it was tried in test copies first and approved by the user.

**Karzul, the Molten King**
- **Molten Blade** now **Melts** what it damages, attacking or striking back: the target loses its Armour, Shield and Plate for good and can't gain any until it is Cleansed. An "M" badge on the Unit and the Debuffs list show it.
- **King's Heat** warms his army too: your Units standing on a burning tile have +1 Attack (Flameborn ones still get another 1 from Molten Crown).
- Five new Daemon cards, painted, in packs, drafts and Harvest Run: **Slag Spitter** (3 Mana, 2/4, Ranged 2, Flameborn; its attacks Melt), **Ember Charger** (4 Mana, 4/4, Haste, Flameborn), **Meltdown** (2 Mana: Melt an enemy, then 2 damage), **Turn the Blade** (3 Mana: an enemy Unit attacks another enemy Unit in its reach and is struck back; with none in reach it strikes itself; the board shows who gets hurt before you cast it) and **White Heat** (1 Mana: an allied Unit gains Haste, and +1 Attack this turn). Daemons have 95 cards.
- His deck takes two of each. Out go Ash Oracle, Slag Brute and Lava Bath (2 each), Obsidian Golem, Magma Titan, Molten Carapace and The Burning Pact.

**Ondine, Voice of the Deep**
- She controls Units by fighting them. New for her: **Reactive**, **First Strike** (nothing she attacks strikes back, on her turn or when her Reactive hits), **Poison (1)** for 3 turns, and **Shield (1)** on **the one side she faces**; the board draws it a third as wide as other Shields.
- **Duelist**: a Unit her attacks damage loses 1 AP, at once on its own turn (once a turn) or on its next turn if it is hers. It never adds up with being Dragged, and Leaders lose none. When her Reactive strikes, she turns to face that Unit.
- The bot knows her: it counts the AP a step into her reach costs, attacks her from an open side, and turns her Shield towards the danger.

**Sagas**
- **The Burning Pact** needs **2** Elder Demons (was 3), and a Daemon Leader is one of them. Two make a line, three or more a shape, and **every tile next to it burns too**. Its board effect shows the line, then the fire leaping to the tiles beside it.
- **Call of the Old God** needs **a third** of the board under water (was half). **The World Tree Awakens** needs **a quarter** in Forest (was 30%).
- **Judgement of Dawn** and **Wrath of the Wildwood**: Range 3 (was 2) and 3 damage (was 2). **Storm Front**: Range 3 (was 2).

**Zephyra** has 3 Attack (was 2).

Also: the tooltip on a Shield says 2 less damage for each level, as the rules have it (it said 1), and the log says when First Strike stops a strike back.

## v0.211.0

The three Dwarf Sagas play out on the board (29 Dec), after their close-up, like the other eleven. Looks and sound only: no rule or card changed. Everything is drawn in code, and the stone wears the board's own Mountain painting.

- **Every Hammer at Once**: the Plate cracks off each of your Units (with how much each one lost), streams together into one giant hammer, and the hammer comes down on the target with the damage it did.
- **The Hold Is Sealed**: stone doors rise around your Dwarven Constructs and slam shut, chains fly out and bind the enemies next to them (marked Rooted), and everyone else feels it in the ground.
- **Bring Down the Mountain**: each Mountain that falls cracks from the foot up, light showing through, and its peak topples onto the enemies beside it. Enemies with no Mountain near get a fall of rocks.
- All three have the "Watch it on the board" button in the deckbuilder. Movement animation off, or the system's reduced motion setting, skips them like the others.
- The ordinary fire orb no longer flies across the board under these three.

## v0.210.0

Hatchlings that grow, and two strikes redrawn (29 Dec). Sehkara played 112 bot games with and without the growth on the same seeds: 46% without, 51% with, a gain small enough to be luck (the first 56 gave 43% to 61%, the next 56 gave 50% to 41%). Full test of all 15 Leaders with it, 420 games: 12 between 40% and 62%, Malgrith 67%, Nyx'a 38%, Karzul 31%; the two players' seats came out even (194 wins to 192).

- **Hydra Hatchling**: if it is still alive at the start of your next turn, it gains **+1 Health**, once. The badge on the Unit shows it, and a Hydra grown out of it (Moult) keeps it, so the MOULT tag counts it too. One that arrives as your turn begins waits for the next.
- **Darius's strike**: new wind-up, strike and clip. He lifts the sword in front of him with both hands, cape clear behind him, and cuts down into his enemy as the damage lands (he used to swing it up from behind his own head, through the cape). On his Leader card the sword now stays planted under his hand, and his spell clip ends before his hand covers his face.
- **Nyx'a's shot**: new wind-up, strike and clip. She draws the string to her chin with the arrow level, then looses (her string hand used to sit behind her shoulder). The extra bow of light and the big arrow that slid back past her head are gone: the arrow leaves from the bow she holds, and is a little smaller where it sticks.

## v0.209.0

Ondine drags, and Moult bites harder (29 Dec). Bot games on the same seeds before and after: Ondine 29% to 43% (56 games), Thalassa 47% to 49% (48), Sehkara 38% to 43% (56).

- **Ondine's Undertow**: an enemy your Spells or Units Push or Pull takes **2 damage** (was 1), and if it is a Unit it is **Dragged**: 1 less AP on its owner's next turn, never below 1. Being dragged again doesn't add to it, Leaders are never slowed, and Cleanse takes it off. A « badge on the Unit and the Debuffs list show it. The tile it lands on still becomes Flood the first time each turn.
- **Ondine's starter deck** is the deck that drags: in come Gulper Eel, Drowned Matriarch and Breaker Wave (2 each), Crushing Depths, and a second Undertow and Whirlpool. Out go Wavewalker, Water Wraith and Salt in the Wound (2 each), Reef Scout, Barnacled Whale and Call of the Old God.
- **Thalassa's starter deck** gives the Drown Units to Ondine for more bodies that get Tide Surge: in come Deluge Priestess and Floodblade (2 each), Spring Tide, and a second Brine Serpent and Tidebreaker. Out go Gulper Eel, Drowned Matriarch and Surf Breaker (2 each) and Drowning Season.
- **Sehkara's Moult**: a Hydra grown out of a Hatchling has **+1 Attack**. The MOULT tag on the board shows it before you play the card.
- The bot counts the lost AP and the extra Attack.

## v0.208.0

The Dwarves come alive (29 Dec). Looks and sound only: no card or rule changes.

- **Animated Dwarf Leaders**: Motsognir, Magda and Skidbladnir have a painted wind-up, strike and cast in the battle close-ups, each with a clip that moves, and a looping portrait on their Legendary card, like the other 12 Leaders.
- **Their own strikes**, painted and drawn, with their own sounds:
  - Motsognir's great hammer swings over onto the target and molten iron bursts from the blow.
  - Magda hurls cut stone, then a watchtower bursts up under the target.
  - Skidbladnir, who was a ship once, rams the target with the golden ghost of that longship.
- **Five living Legendary cards**: Bring Down the Mountain, Every Hammer at Once, Iron Ancestor, The Hold Is Sealed and The One We Dug Around.
- **Sharper strikes for the older Leaders**, with painted things to strike with instead of drawn shapes:
  - Darius cuts down and back up through the target with his own greatsword.
  - Karzul drives in a fist of molten rock, where there was a drawn fist badge.
  - Nyx'a looses a real barbed arrow, and it stays in the wound.
  - Oakheart's thorned roots writhe across the ground and burst up as a thicket.
  - Zephyra's four cuts land one at a time, each from its own side.
- **A new impact for every Leader**: a soft shockwave and torn streaks of light, instead of the thin rings that looked like a clock face. The damage number now shows in front of the strike.
- "Watch the strike" now shows for the Dwarf Leaders in the deckbuilder. The strike and clip test pages include them.

## v0.207.0

Darius's Muster gives Shield, and the board shows what a Spell can reach (29 Dec).

- **Darius's Muster gives Shield** (the user's call, after trials): a Unit he Musters gains Shield after it enters play, if it has none. That is too late for Imperial Guard, so there is no +1/+1 with it. Before you play the card, "+SHIELD" marks the tiles next to him where it would gain it, and the panel says so.
  - Trials against all 14 other Leaders, 84 games each: Shield alone 57%, Shield with the +1/+1 82%. With no Shield he scored 34 to 41% in earlier trials (44 games each).
- **The bot walks Darius out to Muster.** It hardly ever used the ability; now he leaves his player zone when it's safe, and stays back when he could be killed there.
- **A Spell's reach always shows while you aim it** (the user's call): pick who casts it and every tile in reach glows violet, with a brighter edge on what you can hit. "Show ranges" can stay off. On the 3D board too, where the colour is stronger now.
- **"Show ranges" works on the flat board again.** The painted tiles had been hiding "My Unit's ranges" there. Each range is drawn in its own colour, one inside the other where they overlap, and the menu shows which colour is which.
- **3D view (beta):** the picture lines up with the board in medium-sized windows, where it sat too high or too low. The "3D view" button is back in the board's bottom-left corner, on phones too; it could cover a Mana Well.
- **Every Hammer at Once:** with no Plate left on Motsognir he is no hammer himself, so an enemy next to him is only in reach of a Unit that has Plate. The panel and the hint for no target now say what counts.

## v0.206.0

Motsognir's finisher finds its target, and the bot learns to play Dwarves (28 Dec).

- **Every Hammer at Once** (6 Mana, Saga, Finisher), the user's calls:
  - Spell Ward no longer halves it.
  - Your Leader still casts it, from anywhere, but the target only has to be within 2 of one of your Units with Plate (it was within 2 of the Leader). Cloak, Spellveil and cover count as if that Unit were casting.
  - 8 damage at most (was 10).
  - The target lights up when it is in reach. With "Show ranges" on, so does every tile the hammers reach, as for any Spell. The messages say why a target is out of reach.
- **The Strategist bot and Plate:**
  - It knows Plate wears off by 2 with every fight. It took it for Armour that lasts, and sent Dwarves into fights they couldn't survive. This also counts when it plays against them.
  - It counts Plate as army strength when it decides whether to march.
  - Raise the Armoury only melts cheap Constructs. It used to try the best one first, and fed The Iron Ancestor to the forge.
  - Motsognir, or a Unit with Plate, steps up when Every Hammer at Once would finish the enemy Leader.
- In bot games Motsognir went from 40% to 54% (56 games each). Magda and Skidbladnir are unchanged (22 games each).

## v0.205.0

Karzul fights, and Sehkara's Hatchlings grow up (28 Dec). Both ideas are the user's.

- **Karzul, the Molten King** 3/18 (was 3/13) is a fighter now. Stoke is gone. In its place:
  - **Lava Stride:** when he moves outside a player zone, the tile he left and the tile he reaches catch fire. Units can't be played on that fire until your next turn.
  - **King's Heat:** +1 Attack for each burning tile next to him.
  - **Molten Blade:** his hits go through Armour, Shield and Plate, when he attacks and when he strikes back.
  - **Molten Shield:** Shield (1) toward each burning tile next to him.
  - **Molten Crown** still plays Units on fire, and now puts out the fire nearest him first: his Units or his own strength.
- **Karzul's starter deck** has more Units that burn and hold the line, and two Rings of Fire, for the Spells that killed his own side.
- **Moult (new, Hydra Hatchling):** play a Unit with Heads onto a Hatchling for 1 less Mana. It keeps everything on it, good and bad, and can attack
  at once unless the Hatchling arrived this turn.
- **The bot** knows both: it brings Karzul to the fight and has him strike, and it grows Hydras where they are needed.
- Bot games: Karzul 55% in 56 (37% before), Sehkara 47% in 52 (about 38% before).

## v0.204.0

Four follow-ups to the balance pass (28 Dec), tested in 200 games on the same match-ups as before. Each is a commit of its own.

- **Yusef's starter deck:** two Obelisk Casters, two Noon Heralds and two Judgements of Noon, for two Skitters, Heat Haze, Mirage Veil, Wind Erosion
  and the Caravan Master (39% to 54%).
- **Sehkara's starter deck:** two Hydra Hunters, Hydra Frenzy, Regrowth, and a second Hydra Tyrant and Hydra Broodmother, for her Scarabs, a Skitter,
  the Hydra Charmer and the Caravan Master (33% to 40%, still weak).
- **Reef Colossus** 5/7 (was 5/8), for Thalassa (62% to 54%).
- **Call of the Old God and The World Tree Awakens cost 8 Mana** (was 10). Mana stops at 8 without Mana Wells, so they were almost never played.
- Tried and taken back: Gravecoal Ghouls and Soulfeeders for Karzul (43% to 34%).

## v0.203.0

A balance pass on all 15 Leaders (28 Dec, a night of test games, the bot against itself). Each change is a commit of its own, so any of them can be
taken back. The numbers behind them are in `docs/balance_report_2026-12-28.md`.

- **Rules and numbers**
  - Magda: Mountain Hold gives +1/+1 (was +2/+2), a Watchtower gives +2 Range (was +3), Level does 1 damage (was 3).
  - Skidbladnir: 16 Legend Tokens win the game (was 15).
  - Darius: Imperial Guard gives +1 Attack as well as +1 Health.
  - Thalassa: Tide Surge gives +1 Health as well as +1 Attack.
  - Malgrith: Pyre Rite does 2 damage (was 1).
  - Eyrie Sniper 2/5 (was 3/5), Hurricane Djinn 5/7 (was 6/8), Great Roc 5/6 (was 5/7), Swooping Harrier 3/4 (was 4/4).
- **Starter decks remade** for Darius, Seraphine, Thalassa, Ondine, Nyx'a, Oakheart, Malgrith, Voltaris and Motsognir, with cards from the 157 added in
  v0.195.0: more Units, more of them Ranged, fewer Spells. They are in `decks-v0203.js`; take a deck out of that file and the old one is back.
  Harvest Run takes its starting cards from these decks, so it changes with them.
- Ondine's text says that Undertow also counts her Units' pushes and pulls. It always did.

## v0.202.1

- **Motsognir's Forged Glory gives at most +3 Attack** (approved 28 Dec). Plate itself still goes to 6 and all of it blocks. Until
  now a Unit with 6 Plate had +6 Attack: a 2-Mana Hammer Thane could hit a Leader for 7. In 12 trial games with the cap he won 7,
  lost 2 and had 3 without a result (7, 3 and 2 before), the biggest hit went from 13 to 10, and no Unit of 4 Mana or less hit for 8.

## v0.202.0

- **The bot marches.** With clearly the bigger army it now brings all of it forward, as one move, instead of building up at home until the game
  runs out. Units on a Mana Well stay, and it still doesn't leave its Leader open. On screen a march of 16 Units takes a few seconds.
- **The bot plays Magda.** She drew every trial game: the bot counted a Watchtower's +3 Range and a Mountain's +2/+2 as its Units' own, so
  stepping down to attack looked like a loss, and her army never left its towers.
- **Yusef Fuses only what he is near.** Sun-Glass Fuses an enemy within 3 of him (v0.200 let him Fuse any enemy on Sand, from anywhere). A Glass
  Trap can still go on any empty Sand. In trials he Fused 21 times a game from his own zone and his traps hardly mattered.

## v0.201.0

Tunnel: the Duneborn can get forward (they and the Dwarves were the only factions without a real way to).

- **Every Duneborn Unit with Burrow has Tunnel** (Desert Fox, Sand Wurmling, Sandstalker, Sidewinder, Saltpan Scorpion, Sand Hydra, Mirage
  Assassin, Burrowing Wyrm, Elder Sand Wyrm), and the Scarab Amulet gives it.
  - **Play:** it can be played on any empty Sand within 2 of one of your Units.
  - **Travel:** once each turn, while it is Burrowed, it can go under the Sand to any empty Sand within 3 for 1 AP, past Mountains, Water and
    Units in between. Attacking surfaces it, so it can come up and strike, but not strike and slip away.
  - It arrives like any other step: a hidden Glass Trap goes off (also under a Unit played onto one), and enemy Glass Fuses it.
- Tiles a Unit can Tunnel to have a dashed ring and a TUNNEL label.
- **Tiles outside your zone where a Unit can be played now have a cyan ring**, for every faction's forward summoning. They were hard to see.
- The bot Tunnels too, plays Burrowers forward, and counts on yours coming.

## v0.200.0

Yusef's Glass, after a live game in which most of it landed near his start.

- **Yusef chooses where his Glass goes.** Sun-Glass no longer happens by itself at the start of the turn. Once each turn, for no AP, choose any
  Sand tile on the board, however far away, or any tile within 3 of him. An enemy there is Fused; an empty tile hides a Glass Trap. (Before: the
  weakest enemy within 3, or a trap within 3, picked for you.) So he can move first, and he no longer has to walk up to spread Glass.
- A "Sun-Glass" tag on Yusef shows it's ready; press it, or the ability button. The tiles you can choose light up, the first press shows what
  will happen (who is Fused, which of your three traps goes, whether fresh Sand gives the trap away), the second one does it.
- End Turn reminds you when it hasn't been used.
- Bots choose too: an enemy worth Fusing (one that would reach Yusef, or that can be killed now), else a trap in somebody's way.
- **Walking onto Glass Fuses.** Glass you can see now Fuses an enemy that walks onto it, not only the one it was made under (Flyers aren't
  caught). When a Unit is selected, a move onto enemy Glass is labelled FUSED.

## v0.199.1

Fixes from a live game.

- **The Turn timer shows again.** On computer screens (and phones held sideways) the clock was drawn behind the board, so it counted down and
  ended turns without being seen. It now sits beside the banner of the player whose turn it is, larger, and still turns red at the end.
- **Beginner tips show again** on the same screens; they were behind the board too.
- **Mirage shows on the Unit.** A Mirage Veil, Heat Haze or a Unit's own Mirage puts a shimmering ring and a wave badge on the token (a 2 when
  it will ignore two hits, grey once its own Mirage is used). The card preview, the hover card, the 3D view and the phone panel say so too.
- **"+X Attack this turn" shows as a buff** (Pounce, Blood Frenzy, Headlong, Charged, Hydra Frenzy): green badge and card preview.
- **Burrow is no longer called "hidden in the forest".** A Burrowed Unit has a sand mark, a sand-coloured ring and its own words everywhere.
- **Fused is marked as a debuff** like Root and Stun: a red-rimmed diamond on the token and an entry under Debuffs that says what it does.
  A Fused Unit can't move and takes 1 more damage, but it can still attack.
- The stat tooltip in the card preview lists where a buff came from again (it said "[object Object]").

## v0.199.0

The Dwarves join Harvest Run and the card packs.

- **Harvest Run:** all three Dwarf Leaders can start a run, and Dwarf warbands can stand in your way. New: the Grandmother of Mountains
  (patron), her quest (settle 2 scores in an act), the Hearthforged Enchant (+2 Plate), four story pictures with their texts, a War Standard,
  and what the Harvest Mother has to say about Dwarves.
- **Skidbladnir in a run:** the Oaths of Might, the Road and Reach go to whoever wears him. The Ash Tyrant's Fire Cage takes him off his
  wearer. The fifteenth Legend Token brings a boss down with it, so the boss's ending plays.
- **Dwarf enemies:** a warband's deck leaves out cards that need a Leader to target (Duneborn too). Sleeping Dragons don't march, an Elite's
  Champion is always awake, and a Dragon is never the quarry of a Hunt.
- "Wearer of All Masks" asks for the six factions that gave the Harvest Mother a Mask, as before.
- The Leaders' own four cards that target a Leader (and Sehkara's one) can now be drafted, offered as rewards and found in packs.
- Today's daily run and older run codes give different enemies than before, since there are now seven factions. A run you have already started
  keeps its map.
- **Card packs:** all 54 Dwarf cards, with their own tab in the collection and their own turn in the daily quest.
- **Fixed:** the card preview asked for pictures in an old folder before finding the right one, for the Dwarves and every other newer card.
- **Fixed:** on a phone, the seven faction badges on the title screen ran off both edges.
- 9 new rules tests.

## v0.198.0

Dragons under the Dwarf halls: the first 8 cards (4 Dragons, 2 Dwarves, 2 Spells). The proposal is `docs/dwarves_dragons_first8.md`.

- **Dragon**: may also be played on an empty Mountain next to one of your Units, and walks on Mountains. Asleep it doesn't
  strike back. It wakes a turn sooner when it is given Plate, and when another of your Units dies within 2 of it (each once a turn).
- **Breath (X)**: 1 AP, instead of attacking. Pick a direction, see the 3 tiles and what it does to whom, then confirm. Not on the
  turn the Dragon was played. The blast shows on both screens online.
- **Waking**, **Vigil** and **Debt**: a Dragon's wake-up effect, the Keeper's card at a sleeping Dragon's side, and the Debt-Bearer's death.
- Sleeping Units go dark on the board with a "zzz" label that counts the turns, in 2D and in the 3D view.
- Mountains a Dragon can be played on light up when you pick it from your hand.
- Motsognir's deck: ten cards out, all eight dragon cards in (the two smaller Dragons twice). Magda's and Skidbladnir's decks are unchanged.
- The Strategist knows a sleeping Unit is no threat yet, counts the turns until it wakes, uses Breath, and spends Plate on waking a Dragon.
- 6 new rules tests and 1 new bot test.

## v0.197.0

The other two Dwarf Leaders, both the user's designs. How each line was read is in `docs/dwarves_design.md`.

- **Magda, Castellan Creator** (2/12, Move 2). Her Units climb Mountains for 1 AP and have +2/+2 there. Once a turn, for 1 AP: **Terraform** raises a Watchtower (a Mountain anyone can climb, +3 Range), or **Level** flattens a tile and deals 3 damage to each enemy on it or next to it.
- **Skidbladnir, Hero's Blessing** (1/15, Move 0). A Leader your Units wear: +2/+2, +2 Plate, Haste, Stonewalk, Double Strike and Cleave. He takes half his wearer's damage, rounded down, and passes on when it dies. 15 Legend Tokens win the game.
- **15 cards** and two 50-card decks. New abilities: Double Strike and Bequest. One Saga (Bring Down the Mountain).
- Watchtowers are drawn on the 2D and 3D boards and explained in the tile panel. The combat forecast knows Double Strike and a worn Leader.
- The Strategist bot plays both. It takes a win by 15 Legend Tokens when it is one turn away, but doesn't plan towards it: a switch that made it do so (`legend`) didn't help in 12 test games and is off.
- Skidbladnir's half is rounded down, so 1 damage does nothing to him. In bot test games he won 18 of 24 with that, 10 of them by 15 Legend Tokens (rounded up: 4 of 12). He may now be a little too strong. His Health hardly decides it (4 or more left in 17 of the 18 wins); the number of Legend Tokens is the first thing to try. Magda won 2, lost 0 and drew out 9 of 11.
- The hover card before an attack takes only his share off his Health.
- **Online rooms open again.** `index.html`'s title still said 0.192.0, and the server lets in only screens with the title's version, so nobody could have made or joined a room on 0.195 to 0.197. A rules test now compares the two. Tried in a real two-browser room: Skidbladnir v Magda, up to a win by 15 Legend Tokens.
- All 17 pictures painted (Midjourney, Relax mode). A sheet of the new cards is in `docs/dwarves_cards_v0_197.jpg`.
- **Immolate** now also sets the Unit's tile and the tiles next to it aflame.
- Harvest Run: the Harvest Mother's ending waits for the player, and the stats screen after a run is no longer covered.
- Clicking a Leader in the deck preview shows Attack, Health and AP.
- The Dwarf Unit Oathkeeper is now **Oathsworn Widow** (a Humanum Unit already had the name).

## v0.196.0

A seventh faction begins: the Dwarves, with their first Leader. Design by the user; how each line was read is in `docs/dwarves_design.md`.

- **Motsognir, Forged Glory** (2/12, Move 2). Plate (3), Forge-Aura, Forged Glory, Unburdened, and Raise the Armoury for 1 AP.
- **Plate** is armour that wears off: 2 after every fight. Under Motsognir it also adds to Attack, and a Unit whose Plate breaks gains 1 AP. Tokens show it as a copper number.
- **31 cards and 3 tokens**, and a 50-card deck. New abilities: Smith, Refit, Reckoning, Stonewalk, Well Miner, Heirloom, Dwarven Construct, Armoury.
- One Saga (The Hold Is Sealed) and one Finisher (Every Hammer at Once).
- Playable in Versus Bot, local and online matches and the deckbuilder. Not in Harvest Run or the card packs yet.
- All 35 pictures painted (Midjourney, Relax mode); music, battle close-ups, colours and an anvil emblem of their own.
- The title screen copes with a faction that has one Leader.
- The Strategist knows that Plate wears off and that a wall or Armoury is worth less than a fighter (it was spending over 7 Constructs a game on Armouries).
- Tests: 8 new Dwarf tests; the attack-forecast test now counts Health a Hydra regrows in the middle of a fight.

## v0.195.0

Approved 27 December: the new cards and their art, Sehkara's rework, the Strategist as the standard opponent, and six Leader changes.

### Leaders

- **Darius:** Muster costs 1 AP for each Unit played next to him, twice a turn at most. It took all his AP, so once a turn.
- **Voltaris, Zephyra:** 13 → 11 Health.
- **Seraphine:** Grace grows a Unit twice at most (+1 Attack, +1 Health each time, still once a turn). Shield has no limit.
- **Thalassa:** Tide-Sovereign heals 2 (was 1) at the start of her turn on Water or Flood.
- **Oakheart:** Rootcall reaches any empty Forest within 2 of him, not only next to him.
- **Sehkara:** her tested deck is her starter deck (8 of the new cards in it). Every other starter deck is unchanged.

### Opponents

- **Versus Bot: the Strategist is the standard opponent.** A saved Normal moves over once; Easy, Hard, Brutal and Classic stay as picked.
- It thinks a little less about the later moves of a long turn, so turns stay near 8 seconds. In online rooms, where it can't think in the background, it thinks half as long.
- **Harvest Run:** enemies are played by the Strategist and know what the fight is about (hold the ground, chase the Caravan, guard the Shrine). Difficulty is how long it thinks: Normal half its usual time, Hard all of it, Brutal one and a half times. Easy keeps the old gentle bot. Hold the Heartland's rules are unchanged.

### New cards

- Every faction now has 90 cards: Humanum +21, Nereids +22, Elphin +28, Daemons +27, Sylphs +37, Duneborn +22 (on top of
  the 8 made for Sehkara). They live in `cards-v0194.js`.
- 20 new abilities, each from its faction's identity. Humanum: Banner, Pike, Last Rites. Nereids: Breaker, Wake, Drown.
  Elphin: Wildstrike, Trailbloom, Festering, Saproot. Daemons: Cinderwake, Blood Price, Rampage, Firefed. Sylphs:
  Slipstream, Dive, Thermal, Charged. Duneborn: Nest, Entombed. Retinue (a Unit that brings friends) is shared.
- Sehkara: a Duneborn player's own zone can turn to Sand and their Leader starts on it; extra Heads attack for no AP; a new
  Head gives +1 max Health and heals 2; new 50-card deck. The attack preview and the battle close-up show the growth.

### How the Strategist plays

- A new bot difficulty, **Strategist**, beside the old levels in the setup screen.
- It plans whole turns: a walk of several hexes with an attack at the end is one choice, and choices are strung together to the end of the turn. The old bot looked two hexes ahead.
- It reads threats on the real board: attacking costs 1 AP, and terrain and other Units block the way. The old bot counted Move + Range in a straight line.
- It looks for a Leader kill each turn, Spells included, and plays the whole line when it finds one.
- Before it settles on a turn it looks for your kill on its Leader, and picks another line if there is one.
- It races, sieges, defends or develops. At the start of a turn up to three of these plans compete: each finds its best lines, the best attacks your Units could answer with are played out, and the line that leaves it best off wins. The plan carries over between turns.
- The check for your kill always gets a minimum of thinking, so a slow or busy computer doesn't make it careless.
- It is wary of Sand that could hide a Glass Trap. It knows how many traps are out, never where.
- Runs offline, no AI calls. Code: `strategist-bot.js`. Tests: `tests/bot/` (no browser needed).

## v0.192.0

Duneborn: Glass Traps (approved 26 Dec, deliberately strong so it can be dialled back).

- **Glass no longer burns. It traps and marks.** An enemy standing on Glass is **Fused** until the end of the Glass maker's next turn: it can't move and takes +1 damage from every attack and Spell. Your own Units on your Glass are unaffected (no more burning your own side), and Glass is still Sand for every Sand card.
- **Glass Traps: hidden Glass in the Sand.** Only their maker sees them (a faint dashed shimmer and a "Trap" badge); everyone else sees plain Sand. An enemy that steps on one shatters it: 1 damage, its move ends, and it is Fused. **Flyers pass over traps** without setting them off, and **a Spell that hits a trap's tile shatters it** harmlessly. Up to 3 per player (a 4th replaces the oldest); they last until set off. Both points are in the Glass and Glass Trap hover text.
- **Yusef, Sun-Glass:** at the start of your turn, the weakest enemy within 3 is Fused (its tile turns to Sand, then Glass, whatever it was). With no enemy in reach, he hides a Glass Trap within 3 instead, turning the tile to Sand. He now does something every turn.
- **Glasswright:** Fuses the weakest enemy on Sand within 3; with none, hides a Glass Trap on empty Sand within 3. **Glass Golem:** Fuses each adjacent enemy on Sand. **Glassfire:** 2 damage and Fused to an enemy on the target Sand tile; an empty target becomes a hidden Glass Trap. **Sunfall:** destroys a Fused target (a Leader takes 7).
- **The bot can't see your traps** (it plans as if they were plain Sand). **Online, the server keeps each player's traps out of the other players' copy of the game** and springs them itself when a Unit steps on one, the way it already hides hands.
- Glass looks like glass now: a pale glazed sheen with glints and cracks, and a "Glass" badge with the rules on hover.

## v0.191.3

- Balance (approved 26 Dec, deliberately strong so it can be dialled back): **Sehkara gains A Hundred Husbands.** When she destroys an enemy Unit with an attack, she gains +1 max Health and heals 1, and the fallen grows back as a Hydra Hatchling on its tile (up to 3 Hatchlings, one more than Brood allows). From her flavour: "Each grew back as a son."
- **Glass no longer stops your own Burrow.** A Glass tile now stops Burrow only for its maker's enemies, so Yusef's Glass works with Sehkara's Burrowing Units instead of against them.

## v0.191.2

- Balance (approved 25 Dec from the Leader-kill baseline, docs/balance_report_2026-12-25.md): **Sehkara's Head cap rises from 2 to 3**, the same as other Hydras. She lost 11 of 17 games to a Leader kill and won none; as she survives hits she now grows into a third attack.

## v0.191.1 — Clearer screens, less clutter

- **Keyword names read as words:** "Last Wish Blast (1)", "Aura Shield", "First Strike" instead of
  the code names (LastWishBlast…). Hovering still shows the rule.
- **Harvest Run fight box** shows in full on your first turn, then folds to a small tab under the
  enemy banner ("Seize · held 0/2 · turn 2/8 · Quest 0/3"). Click it to open or fold it again.
  It no longer covers the board's edge.
- **No "3 wasted" in the Mana bar** (it read like an error at the start of a turn). End Turn still
  warns when Mana would be lost on cards you could play; the Mana bar's hover text still says it.
- **One turn announcement:** the "P1 Action Phase — Turn 4. Mana 6/6." line is gone (the round
  box, the banner and the Mana bar already say it). The turn splash says "Round", like the round box.
- **3D view button** moved from beside End Turn to the view buttons (Show ranges, Arrows).
- **Decks:** only a deck with a problem gets a badge (every official deck said "Legal").
- **Unit Attack and Health numbers on the board** are about 25% bigger.
- **Title screen:** the Packs counter is a proper red badge again ("Packs & Collection 7").
- **🧪 Test pack** in the collection (the "Your collection" box and the card grids): open as many as you
  like. It plays the full opening but uses no pack and adds nothing to your collection or dust.
## v0.191.0 — A shorter, clearer Match Setup

- **Versus Bot:** you pick the opponent once, in "Choose your opponent". Player 2's full panel is
  gone; their deck, the bot's difficulty and its style sit under the opponent portraits. Player
  count, teams, the "Play against bot" box and the Harvest Run button are hidden here (they
  mean nothing against one bot).
- **The Start bar stays on screen** at the bottom of Match Setup, with a one-line matchup
  ("Darius vs Thalassa · Balanced · ⏱ 60s"). On phones Start is full width with small buttons below.
- **Leader ability text** shows two lines until you press "Show abilities" (or click the text).
  Your choice is remembered.
- Local 2-Player and Play Online keep both full player panels.
- Phones: three opponent portraits per row instead of two.
## v0.190.2 — Turn timer: easier to find, more lengths, a warning bell

- The **Turn timer** is now the first row of Match Setup's Rules, so you don't have to scroll for it.
- New lengths: 30 seconds and 5 minutes, plus **Custom…** (10 seconds to 10 minutes).
- When the timer turns red, two quick bell strikes ring. It rings once per turn, and online only
  on the screen of the player whose turn it is. Red starts at 10 seconds left (on very short
  turns, the last third, at least 5 seconds).
## v0.190.1 — a fairer blighted Heartland, and a painted Harvest Pack

- **Blighted Heartland fights are fairer.** Measured: the 4 Blight tiles often landed inside the Heartland, so your defenders took 1 damage a turn for holding it. In a Heartland fight the Blight now lands 2 or more hexes from the centre, and a blighted Heartland starts with 1 more Resolve (7, or 6 at Mask Heat 1+) to make up for the Blighted Husk. Other blighted fights are unchanged.
- **The Harvest Pack has its own painting:** a scarecrow before a great harvest moon, crows and lanterns in the corn (made in Midjourney's Relax mode, so no Fast hours).

## v0.190.0 — Harvest Packs: open packs and build a collection (a first version)

- **Harvest Packs.** A new **Packs & Collection** button on the title screen. A pack holds 5 cards:
  - 3 Common;
  - 1 foiled card that starts Common and can roll up (20% Renowned, 6% Fabled, 1.5% Legendary);
  - 1 Renowned that can roll up (18% Fabled, 4% Legendary), with a 10% chance of being foiled;
  - plus 5 to 15 card dust and up to 10 cosmetic dust (both for later: dust will buy a chosen card or looks).

  The odds are shown on the packs screen. You keep every copy.
- **Opening a pack.** Drag across the top of the pack to tear it open (or click it twice, or press Enter). The cards rise out face down; click each to turn it over, or turn them all over.
  - Fabled and Legendary backs glow before you turn them; a Legendary's glows in its faction's colour and trembles.
  - A foil card flashes a rainbow sweep and keeps a foil sheen.
  - A Fabled card pops with gold light rays and sparks.
  - A Legendary rises with spinning rays in its faction's colour, a flash, a shake and a "Legendary!" banner, and its painting loops.
  - New cards are marked NEW.
- **Full-art cards you can inspect.** Cards show their whole painting with the name over the foot, in their rarity frame. Click any card (in a pack or in the collection) for a big view with its rules, what its keywords mean, its flavour text and how many you own.
- **Your collection.** By faction, rarest first, with how many of each you own and foil counts; cards not found yet show greyed out.
- **Earning packs (a mix):**
  - Every Harvest Run boss you beat gives a pack.
  - A win against the bot or online gives 25 Seeds, up to 4 wins a day.
  - A daily quest (win as a given faction) gives 50 Seeds.
  - 100 Seeds buy a pack.

  New players start with no packs or Seeds. Local 2-player games don't earn.
- **A preview.** The collection is saved in this browser only, and every card stays free in deckbuilding for now. Collections move to the server when accounts come.

## v0.189.7 — Duneborn bring the desert, Leader fixes and pose holding

- **Balance: the Duneborn start with Sand.** A Duneborn player begins with 3 tiles of Sand on the main board just in front of their zone, nearest their Leader, so their Sand cards work from the first turn. In a 31-game paired bot test (same seeds, rule off then on) Duneborn went from 28% to 47%. The gain was mostly Sehkara's (22% to 62%); Yusef was about level (a small sample). Approved 24 Dec.
- **Leader clips redone:**
  - Emperor Darius's strike: one natural sword stroke in front of him (the old lift looked wrong and passed through his cape).
  - Karzul's portrait: just smoke drifting off him (no more throbbing lava).
  - Nyx'a: her bow arm now stays in front after the shot (it used to swing behind her back), and her cast and portrait loops no longer have big flying leaves.
- **Hold a pose.** On a Leader's living card in the deckbuilder, click one of the dots to hold the card on that pose (portrait, wind-up, strike or cast); its clip loops. Click it again to let it cycle. The game remembers your choice for each Leader.
- **What a Leader does, everywhere you pick one.**
  - The deckbuilder's Leader panel now lists what each of their keywords and terms means (Spell Ward, Ranged, Sun Glass, Sand, Glass...), and their rules text has hoverable keywords.
  - The Harvest Run Leader choice now shows the chosen Leader's rules and keywords (it showed only name and Health).
  - The draft's Leader line has hoverable keywords too.
- **Road portraits:** the pleased versions of the Hedge Witch, the Tinker, Captain Vey and the scout now move too.
- Leader clips now carry the version in their address, so updated clips reach players straight away.

## v0.189.6 — Boss music, boss intros and living road portraits

- **Each act has its boss's music.** In a Harvest Run the map and every fight of an act play a theme for that act's boss, made in code like the rest of the music:
  - The Scarecrow King: hollow D Dorian with a creaking pole.
  - The Drowned Bell: slow, wet G minor, with a deep bell tolling.
  - The Ash Tyrant: D harmonic minor over war drums.
  - The Harvest Mother: C double harmonic with a low choir.
  The boss fight itself plays its theme faster, with the bell, drums or choir every bar and a deeper bass. Outside a run, music still follows your faction.
- **Boss intros move.** Each boss's intro slide (the act opening and the Mother's arrival) plays a looping clip: the Scarecrow King's eyes kindle as his crows take off, the Drowned Bell tolls in the mist, the Ash Tyrant rises in his embers, and the masks circle the Harvest Mother (her face stays hidden).
- **Road portraits breathe.** The Hedge Witch, the Tinker, Captain Corvan Vey (calm and furious), the scout and the Peddler each have an idle loop on the road.
- Ten new Midjourney Animate clips, 330–400 KB each, loaded only when shown. Reduced motion or ?leadervideo=off turns them off.

## v0.189.5 — Living Legendary cards and the Scarecrow's lantern

- **All 23 Legendary cards now move.** Each painting is a gentle looping Midjourney Animate clip that fades in over the still: flames churn, storms roll, banners stir, the World Tree's heart pulses. They play wherever a Legendary card is shown large: the deckbuilder's card panel and Harvest Run's card preview. Each clip is a small WebM (330–400 KB, 8.1 MB for all 23), loaded only when that card is shown. The three test cards from v0.186.11 now use the same clips.
- **The Scarecrow King's lantern.** Each of his three road questions plays its own loop over his portrait: he tilts his head as he asks, lifts his lantern toward you, or the corn sways around him.
- As with the Leader clips, nothing plays for players who ask their system for reduced motion, and ?leadervideo=off turns all of them off.

## v0.189.4 — The spreading blight

- **The blight spreads toward you.** Each step you take on the map, fight and Elite stops ahead turn blighted, starting from the boss end: 1 stop a step in Act 1, 2 after that. Blighted stops get a grey node with a crawling green ring and a "Blighted" label, and the map says when the blight spreads.
- **A blighted fight is harder:** a Blighted Husk joins the enemy, and 4 tiles near the middle of the board are Blight for the whole fight (a Unit that ends its turn there takes 1).
- **And it pays more:** 1.5× Kernels, and a choice of 4 stronger cards instead of 3 (cost 3 or more; 5 or more after an Elite).
- Race through the clean stops, or take the blight on for the bigger rewards.

## v0.189.3 — The road: travel encounters and the cast

- **Something happens on the road.** Walking between stops, an encounter sometimes waits before you reach the stop: about 1 step in 3, plus the set meetings below. Each has a painted portrait (new Midjourney art, made in relax mode), and you go on to the stop afterwards. Solo runs only for now.
- **A recurring cast who remember you.**
  - **Captain Corvan Vey** blocks the road once every act with a sellsword warband from one rival faction. Fight him, pay his toll or shove past, and he remembers it. Beat him and he comes back for a Duel Elite. Shove past and he returns with more men (Iron Hide). Pay and his toll goes up. Beat him twice and in Act 3 he kneels and offers his sellswords (1 of 3 strong cards of his faction) or repays his old tolls.
  - **The Hedge Witch** sells a charm for the road (20 Kernels: +2 maximum Health). If you have paid her before, at an event or on the road, she fusses over you for free (heal 5).
  - **The Tinker:** help with his broken wheel (15 Kernels) and he comes back with a free Enchant (1 of 2). Old customers from his cart get the same.
  - **A wounded scout:** bind his wounds (10 Kernels) for 1 extra Mana in your next fight, and he may find you in a later act with a card (1 of 3).
  - **The Peddler** sells one card cheap (20 Kernels, 10 for regulars).
- **The Scarecrow King asks.** In his act he steps out of the corn 2 or 3 times with a lantern and asks a question, and each answer sets one thing in his fight:
  - Fire or the dark: his Strawmen burn when they fall, or rise Cloaked.
  - Open ground or a wall at your back: he starts a step nearer you, or further back already ringed by corn.
  - Corn toward you or away: his field grows a turn sooner and nearest your Units, or away from them.
  He repeats what you told him when his fight starts, and his card lists it.
- **Weather.** A storm (the next fight starts with 6 Flood tiles) or a dry wind (6 Sand tiles): press on for 15 Kernels, or shelter and heal 2.

## v0.189.2 — Patron quests

- Your faction's patron now sets a quest once each act. It shows in the fight box at the top right of every fight, with its progress, and on the map bar.
  - Humanum: win a fight with 3 of your Units next to your Leader.
  - Nereids: win a fight with 6 or more Water or Flood tiles on the board.
  - Elphin: win a fight with 3 of your Units standing in Forest.
  - Daemons: burn 3 enemy Units to death with fire this act.
  - Sylphs: make 4 kills with Flying Units this act.
  - Duneborn: turn 8 tiles to Sand in one fight, and win it.
- Completing the quest strengthens your Blessing (its Favour). Full Granary gives 25 more Kernels. Hardy gives +3 more maximum Health. Anointed lets you Enchant another card. The Patron's Champion offers another strong card. A Lighter Pack removes 1 more card. Early Sight, Early Spring and The Patron's Mercy each last one more act. Friend of Merchants gives 30 Kernels. The patron screen shows each Blessing's quest reward before you choose.

## v0.189.1 — Mask Heat

- Heat 0–3 becomes **Mask Heat 0–6**. Each level cracks one more of the Harvest Mother's Masks, in the order she wears them. A cracked Mask adds a run-wide rule, and every rule stacks:
  1. **Mask of Fire:** one more enemy Unit in every fight; Hold the Heartland starts with 5 Resolve (the old Heat 1).
  2. **Mask of the Flood:** Camps heal 20%; after a boss you heal a third of your wounds (the old Heat 2).
  3. **Mask of Shields:** bosses have 4 more Health; War Standards have 3 more (the old Heat 3).
  4. **Mask of the Gale:** enemy Units have +1 Move on their first turn of every fight.
  5. **Mask of Sand:** a Scarab rises with the enemy in every fight.
  6. **Mask of Growth:** bosses heal 2 at the start of each of their turns. The Mother is maskless.
- **Cracked Masks are unbound in her fight.** Each cracked Mask she isn't wearing still works, weakly, every turn, and cracked Masks work at full strength when she wears all six. Her card and her Mask banner name the unbound Masks.
- Win a run of 2 or more acts at your top level to crack the next Mask (daily runs don't count). Players who had Heat 1–3 unlocked keep it.
- Winning at Mask Heat 6 reveals that the Masks were seals the six peoples put on her, not her faces; her face stays hidden. New achievement: **Unmasked**.

## v0.189.0 — Elite rules

- Every Elite (☠) now bends one rule around its Champion, like a Balatro boss blind. The rule is shown under the stop on the map and in its tooltip, so you can choose your road around it. It also appears on the fight box and in the log.
  - ⛨ **Iron Hide**: the Champion takes at most 3 damage from each hit.
  - ⛉ **Bodyguard**: the Champion can't be attacked while another enemy Unit stands next to it (Spells still reach it).
  - ⚑ **Rally**: the first time the Champion drops to half Health, it falls back and calls 2 Units to its side.
  - ♥ **Blood Price**: each time another enemy Unit dies, the Champion heals 2.
  - ⚔ **Duel**: the Champion takes double damage from your Leader, and half from everything else.
  - ✸ **Last Stand**: when the Champion falls, every other enemy Unit gains +2 Attack.
  - ➶ **Swift**: every enemy Unit has +1 Move.
  - ✶ **Thorns**: a Unit that attacks the Champion takes 1 damage.
- Rules are drawn from their own seed, so existing run codes still make the same maps; runs in progress get rules on their Elites when loaded. The bot plans with the damage rules in mind.

## v0.188.5 — Animated Leaders

- All 12 Leaders in use now come alive. Each has an attack clip and a cast clip that play in the battle close-up as they strike or cast, plus a looping clip on their Legendary card in the deckbuilder. That is 36 Midjourney Animate clips at low motion, each a small WebM of about 170–890 KB (12 MB in all). A Leader's clips load only when that Leader is in play.
- On by default. Settings → Board → "Animated Leaders" turns them off (`?leadervideo=off` in the address works too). Clips never play with reduced motion, and the still painting is used wherever WebM can't play.
- Each clip is framed like its still pose: Seraphine's attack, Karzul's attack and Yusef's cast are zoomed in as their stills are, and Karzul's cast is mirrored.
- Darius's and Thalassa's card loops start from their own card paintings.
- tests/leader-video.html shows every still next to its clip.

## v0.188.4 — Leader video test

- Test, off by default: Midjourney Animate clips for two Leaders. Emperor Darius and Ondine each get an attack and a cast clip, and Ondine's Legendary card gets a looping portrait. Each clip is a small WebM, about 260–360 KB, 1.6 MB for all five.
- With the test on, the battle close-up plays the clip over the still pose as the Leader strikes or casts. The deckbuilder's living Legendary card plays each stage's clip in place of its still.
- Turn it on with `?leadervideo=on` in the address; it is remembered, and `?leadervideo=off` turns it off. Clips never play with reduced motion, and the still is used wherever WebM can't play.
- A/B page: tests/leader-video.html.

## v0.188.3 (2026-12-24)

Harvest Run boss reworks, with painted and animated boss moments.
- Scarecrow King: the field grows. From his 3rd turn a ring of tall corn rises around him each turn (1, 2, then 3 hexes out; at most 6 tiles a turn and 40% of the board). Below half Health: Strawmen every turn and two rings at once (he no longer sets his own field alight). When he flees he prefers corn.
- Drowned Bell: the banner shows how far out the tide is. Once the tide reaches it, every unhit turn drowns: your Units on Water or Flood take 1 and it heals 1 (Drowning).
- Ash Tyrant: below half Health he is Enraged and drags your Leader into a Fire Cage (6 Health) next to him. The caged Leader can't act and takes 1 at the start of each of your turns; nothing else can hurt them in there. Break the cage to free them. Replaces the falling cinders. The bot guards its cage.
- Boss moments (harvest-boss-fx.js): the field growing, the Scarecrow fleeing, the Bell ringing, the tide rising, the cage and its breaking get a painted strip with a Midjourney Animate clip (WebM, about 350 KB each), a sound and a caption. Repeating beats play in full once per fight, then as a caption. Off with movement animation; falls back to the painting where video can't play.
- Fire Cage card art; new boss tips.
- Server: harvest-cards.js, harvest-boss-fx.js and saga-preview.js added to the public file list (they would have 404ed live), and .webm served as video/webm.

## v0.188.2 (2026-12-24)

- The 16 Harvest cards have their own Midjourney paintings (they borrowed boss and token art before). Prompts in docs/midjourney/harvest_cards_v0_188.txt, picks in jobs.csv.

## v0.188.1: the Harvest cards; the Harvest Mother leads from her own zone
- **The Harvest Mother** is the enemy player, the conductor of the blight: she starts at the front of her own zone, awake from turn 1 (no Dormant opening). Her Masks now choose what she draws: each turn, the card she draws becomes one of the faction whose Mask she wears.
- **The Harvest cards** (harvest-cards.js), the blight's own cards. The Scarecrow King, the Drowned Bell and the Ash Tyrant now fight with them instead of a faction deck: the shared core once each and their signature cards twice, with Harvest Units waiting on the board.
  - Core: Strawman, Crow Flock (Flying; its target's owner loses 1 Mana next turn), Blighted Husk (leaves Blight when it dies), Rows of Corn, Creeping Blight, Harvest Moon, Scythe Wind, Rotting Granary (a Strawman rises next to the bearer each turn).
  - Scarecrow King: Lantern of the Field (flees 7 hexes), Straw Double (swaps with a Strawman), The Long Rows (a ring of corn).
  - Drowned Bell: Undertow (drags an enemy toward Water), Drowned Choir (the Bell takes 1 less while it stands in water), Bell Rope (the tide rises 2 rings when Silent).
  - Ash Tyrant: Ember Herald (fire where it dies), Chain of Cinders (marked Units take 2 when he kills), Crown of Ash (1 less damage while Gloating).
- **Corn** on the board (rows of stalks): costs 2 AP to enter (not for Flying), and a Unit in corn can only be attacked from next to it. Fire burns it away; Scythe Wind cuts it down. **Blight** (dark, speckled ground): a Unit that ends its turn on it takes 1.
- The bot values corn, Blight and the Harvest Artifacts, so it plays them (checked: it cast Harvest Moon, Rows of Corn, The Long Rows and Straw Double and equipped the Lantern, Bell Rope, Granary and Crown).
- Card art for now borrows the nearest painting (boss portraits, Strawman, Husk); their own paintings come next.

## v0.188.0: Harvest Run bosses are a force of nature, with moods
- Every boss now starts in the middle of the board, not in an enemy zone, and opens **Dormant**: it neither moves nor attacks until its 3rd turn, or until something hits it. You get your build-up, and striking first is your choice.
- **Moods:** each boss has a mood, shown where a Leader's title goes on its banner and on its card, which changes with what you do to it:
  - Scarecrow King, **Watchful**: hit him for 6+ in one turn and he is **Fleeing**: he runs up to 5 hexes into the corn (Forest and Plains) away from your Units and is Cloaked until his next turn. Surround him first.
  - Drowned Bell, **Tolling**: a turn nobody hits it, it goes **Silent**: the tide rises one ring in from the edge of the board and it heals 1. Hit it for 5+ in one turn and it is **Ringing**: your Units next to it are Stunned.
  - Ash Tyrant, **Proud**: when he kills a Unit he is **Gloating** and doesn't move on his next turn: your opening.
  - Harvest Mother: her Mask is her mood; her Mask order now counts from the turn she wakes, so she still opens with Fire.
- Boss slides on the map say where the boss waits and what sets off its mood.
- Plan for the next steps, with the neutral Harvest card list for approval: docs/harvest_run_plan_2026-12-24.md.

## v0.187.5: watch a Saga from the deckbuilder; the rarity ladder
- Deckbuilder: a Saga card's panel has "▶ Watch it on the board". It opens a window with a small staged board where the card's Leader casts it, with the Saga's full board effect and close-up (even if motion or spell close-ups are off in Settings; those stay off in your games). Replay plays it again; Close or Esc shuts it. All 11 Sagas.
- Hovering a rarity name (the deckbuilder's card panel, Harvest Run cards, the board's side panel) or a card frame's gem or crest shows the rarity ladder: Legendary, Fabled, Renowned, Common from rarest down, with the card's own tier marked and how many cards hold each (23, 60, 113, 179).

## v0.187.4: the Harvest Mother speaks, and shows every Mask
- Before her fight the Harvest Mother speaks to your Leader by name, over her portrait: two short slides, then "Face her" starts the fight (solo runs; co-op goes straight in).
- Mask of Growth (her heal) is now last in her order: fire, flood, shields, gale, sand, growth. Early in the fight she had rarely been hurt, so Growth did nothing.
- Playtest: she put on all six Masks before you had seen them all. Below half Health she now hurries through every Mask she hasn't worn yet, one turn each, and only then wears all six at once. The banner, her card and the hint say what comes next. Checked: hurt below half on her second turn, she wore flood, shields, gale, sand, growth, then all six.

## v0.187.3: Harvest Run Skirmish enemies fight again
- Bug (found on the live site): in a Harvest Run Rout Skirmish the enemy Units never moved or attacked. Since v0.181.0 a Skirmish has no War Standard, and the War Standard is the enemy's Leader; the Planner bot scored any position without its own Leader as already lost, so every move looked equally hopeless and it ended its turn. A seat that never had a Leader now plays on, scoring everything but its Leader's safety (a seat whose Leader died has still lost).
- A Leaderless warband also has nothing to protect, so it fights rather than waiting just out of reach: it worries less about being hit back and presses toward your Leader from the start. Checked: the warband now closes in and attacks (Darius 12 to 6 Health over four turns with nothing played against it).

## v0.187.2: the hand peeks, a 3D beta label, bigger tap targets
- On screens 720 px tall or more, the resting hand shows the top of each card (its cost and the top of its art), not just its title bar, so you can plan while looking at the board; hover still raises it. The board is 52 px shorter to make room, so nothing covers a tile. Shorter windows keep the slim strip.
- "3D board (test)" is now "3D view (beta)" on the board button and in Settings, and the button's other label says "2D view".
- Bigger tap targets: full screen 22x20 to 28x28 (40x40 on phones), "Keep hand up" and Arrows 24 px tall, the tile panel's close button 24x24.
- New screen baseline.

## v0.187.1: a fixed thinking budget for sims
- The Planner bot thinks against the clock (Normal: 400 ms a decision). In sims that made the bots weaker whenever the computer was busy (several sims at once, a hot laptop), so two batches of the same games could disagree. CornSim.run({ trialsPerMs: N }) now counts the bot's trials instead of milliseconds: each decision gets budgetMs × N trials, whatever the load. The same seed with the same budget plays the same game move for move (checked: two runs, 113 decisions, 6,651 trials each, identical results).
- Off unless a sim asks for it; normal play still uses the real clock, and every deadline is worked out exactly as before. The report says which budget was used (report.planner).

## v0.187.0: a board that is drawn once, and one "Show ranges" button
Speed
- The board's hexes are drawn once per board shape and kept between redraws. Each redraw resets a kept hex to how a new one would look (its class back to the base, anything the other layers wrote on it removed), then every layer decorates it as before; a new board shape (a Harvest Run fight, a 4-player board) draws fresh ones. The terrain emblems and the Heartland outline stay with them, and the board's gradients and patterns are no longer thrown away and rebuilt each time (every layer that adds one already checks for it first; replacing them made the browser repaint every tile that used them). New elements per redraw: about 570 down to about 240.
- The Action Feed linked card names in every line on every redraw, copying the whole card list each time to see if it had changed; each line's linked text is now remembered.
- Screen tests: all 12 scenes' redraws 263 ms to 220 ms in total (about 16% faster); a bot turn's redraws 461 ms to about 410 ms.
- Checked by drawing the same game both ways (window.CORN_KEYED_BOARD = false keeps the old path) and comparing every element and attribute on the board: identical after 17 kinds of change (selecting, moving, cards, every overlay mode, symbols and coordinates, both board views, ending turns) and in a Harvest Run fight, apart from the order of entries inside the board's defs, which does not change the picture. A click on a kept hex still runs each handler once.
UI
- The overlay row ("Overlay Auto Danger Unit Both Off Layers ▾ T") is now one "Show ranges ▾" button. Its menu lists the five choices in plain words, each with a line saying what it shows (Automatic, Enemy danger, My Unit's ranges, Both, Nothing), then the Unit range checkboxes and, with 3 or 4 players, "Danger from". The button lights up while something is shown and the short legend sits beside it; T still switches between them. In a narrow window the bar now fits on one line, which gives the hand 20 px more room.

## v0.186.13: bug fixes, faster redraws, small UI fixes
Bugs
- The ability targeting banner (Call Tide, Stoke, Absorb, Expend) never went away once shown, including after the bot used one: its style overrode the hidden attribute, so a stale "No legal target. Cancel to go back." sat over the top of the board for the rest of the match. It now hides when the targeting ends.
- The "Teams" choice (Free-for-all / 2 v 2) showed in 2-player setup for the same reason; it now shows only with 4 players.
- Harvest Run end screen: Damage dealt, Biggest hit, Damage taken and the Heavy Hitter achievement counted the damage asked for, not the Health actually lost (a fully Shielded hit could count as the biggest hit). They now count Health lost, without overkill.
- The Harvest Mother holds her Units while her Mask is announced; if that animation never finished (a stuck close-up, or a page with paused animation frames) her turn waited for good. It now waits 12 seconds at most.
- Harvest Run camp: Rest said "Heal 31 (to 102/102)" when already at full Health (and the full amount when less was missing); it now says "Already at full Health" or the real amount.
Speed
- The stone tablet and its sunken edge (about 735 elements) were thrown away and put back on every redraw; they now stay in place like the painted ground. The Action Feed was rewritten twice per redraw and forced a page layout each time; it now changes only when a line does. Bevels, rims, terrain symbols and coordinates that are hidden are no longer built (about 400 elements per redraw). In a test match a redraw's layout went from 12.3 ms to 7.5 ms and the board from 5,817 to 5,405 elements.
UI
- Phones: the hand's Mana line wraps instead of running off the screen ("5 wasted" was cut off), and the greyed-out Card Ability button no longer squeezes beside End Turn ("CARD AB...").
- Long names in the Leader banners (Harvest Run bosses such as "The Harvest Mother") use a smaller font instead of being cut off.

## v0.186.12: a faster Harvest Run
- Harvest Run fights redraw about 44% faster (25.7 ms to 14.5 ms with 27 Units on the board). The Run's info box rewrote itself and measured the Leader banner inside every redraw, forcing a full page layout each time; it now changes only when its text does and is placed once per frame. The board's tile painter also skips tiles it has already painted.
- Sims and the Harvest Run auto-play keep running in a page nobody is watching (they yielded through timers, which the browser slows to about one a minute there).
- tests/harvest.html: a flow mode (CornHarvestSim({ ..., flow: true })) starts the run with 99 Health and wins any fight the bots lose or stall, so a test run reaches the later acts, the boss and the ending.

## v0.186.11: rare cards that move (test)
- tests/rare-cards.html gains row D: three Legendary cards (Thunderbird Matriarch, Elder of the Pyre, Ancient Kraken) whose paintings move, from one low-motion looping Midjourney video each, kept as a 25-still sheet (about 210 KB a card) and crossfaded. Test page only; nothing in the game uses them yet.
- Faster board redraws with equipped Artifacts: each badge looked up its card by scanning every card on every redraw; now a name table is built once (and rebuilt when the Harvest Run forges a new Artifact).

## v0.186.10: the Harvest Mother's defeat as a video
- Her defeat now plays a Midjourney video: the cracked Mask glows through the three blows, light bursts out of the broken eye, a shard flies, and the camera settles close on the Mask as VICTORY lands. It runs on the close-up's own clock (45 stills, crossfaded), so it is skipped and timed like before; the two paintings stay as the fallback while the stills load.
- tests/defeat.html plays A (video) and B (paintings) side by side to compare.
- Sims only: the Planner bot's thinking time can be scaled down for bulk sims (CornPlanner.budgetScale; 1 in play).

## v0.186.9
- The Harvest Mother's defeat is now painted in Midjourney: her cracked Mask with molten light in the seams through the three blows, then a shard bursts away in light. Her Mask holds; no one sees her face. VICTORY and the confetti play over the painting.
- The Nereid Flood Mask is re-painted in sea blue.
- Board effects for five more big spells: Conflagration (a fire pillar and burning tiles), Wrath of the Wildwood (thorned roots burst up under each foe), Judgement of Dawn (sunbeams down on each foe), Great Sandstorm (a sand vortex over the new Sand) and Storm Front (chain lightning).
- tests/spells.html: one click plays any Finisher or big spell on a real board.

## v0.186.8: the Harvest Mother's Mask cracks, and winning a run feels like winning

"When you beat her the mask should crack but not fully come off to reveal identity." "Make a big deal like you won... some achievements etc, look towards other games for that."

- **Her defeat:** when the Harvest Mother falls, a close-up plays before the fight ends (after the killing blow's own close-up):
  - Her painting fills the screen and the camera pushes in on her face.
  - Three blows crack her Mask (or the stack of all six in her second phase). Each one snaps, shakes the screen and throws off chips, and light leaks through the cracks.
  - A shard breaks away with a flash. Rays of light pour out of the hole, but behind it there is only light, never her face.
  - "THE HARVEST MOTHER FALLS", then "VICTORY" is stamped in gold as confetti falls. The line under it: "Her Mask cracked, but it held. No one has seen what lies beneath."
  - New sounds: a groan, three cracks, a shatter and a victory fanfare. A click, Space or Escape skips it.
- **The end of a run**, inspired by the run summaries in other roguelikes:
  - A big VICTORY (or DEFEAT) heading, with confetti for a win.
  - Run highlights that count up: damage dealt, biggest hit, enemies defeated, cards played, turns, damage taken, and your most played card with its art.
  - The score adds up line by line, with a tick for each line.
  - New score lines: Untouched boss fights (40 each, for beating a boss without your Leader taking damage) and Enemies defeated (1 each).
  - New achievements pop in one at a time, each with a chime. Then the unlocks show. A click shows everything at once.
- **Achievements:** 20 of them, kept for good, with a list (and their progress) on the Harvest Run setup screen:
  - First Harvest, Mask Breaker, Untouchable, Heavy Hitter (8+ in one hit), Wrecking Crew (150 damage in a run), Reaper (40 kills), Lean Harvest (win with 15 cards or fewer), Hoarder (150 Kernels), By a Thread (win with 5 Health or less), Feel the Heat, Inferno, Daily Bread, Side by Side (co-op);
  - Champion of each of the six factions, and Wearer of All Masks for winning with all six.
  - Achievements only celebrate: unlocks still come from milestones.
- The Humanum ending now says the masks of her halo fall into the furrows (her own Mask stays on).

## v0.186.7: the Harvest Mother's Mask close-up

"How we have Leaders appear for kills, I want her to appear and display her with her new Mask and some effects. Make it feel impactful."

- At the start of each of her turns, before the board effects, the screen goes dark and a close-up of her plays, like the battle close-ups:
  - Her painting sweeps in, in a slanted panel edged in the Mask's colour.
  - The Mask she is putting on falls out of the dark and slams onto her face: a white flash, three shockwaves, the screen shakes, and a burst flies off in the Mask's faction (embers, sea spray, leaves, gold sparks, feathers or sand).
  - Her eyes burn through the Mask.
  - The Mask's name is stamped big beside her ("MASK OF FIRE"), with what it does.
  - Then it cuts back to the board: the Mask has already landed on her token, and the tiles and Units it touched light up as before.
- In her second phase, all six Masks circle in and land at once, with rings in all six colours.
- Six new painted Masks, made in Midjourney in the same style as her portrait: a flame-crowned copper Mask of Fire, a sea-glass Mask of the Flood, an antlered Mask of Growth, a crowned gold Mask of Shields, a feathered porcelain Mask of the Gale, and a sun-rayed bronze Mask of Sand. The banner on the board shows them too.
- Click, or press Space or Escape, to skip the close-up. With motion turned off, only the sounds play, as before.
- On a tall, narrow screen she stands at the top, with the name underneath.

## v0.186.6: inspect the Harvest Run bosses; View deck at the end of a run

"I can't inspect the Harvest Mother card preview either."

- Clicking a Harvest Run boss (the Scarecrow King, the Drowned Bell, the Ash Tyrant, the Harvest Mother) now shows it in the Card Preview: its art, Attack, Health, AP and Range, its rules, and what changes in its second phase. Before, the preview stayed on your own Leader, because bosses have no card of their own.
- For the Harvest Mother, the preview starts with the Mask she is wearing now, what it does, which turn of 2 it is and which Mask comes next.
- Enemy War Standards show in the preview too, with what they mean in that fight.

"Final deck on the end of run screen can't inspect card either."

- Fix: the Harvest Run info panel (top right) sat over her corner of the board and hid the Mask coming down onto her face. It now fades out while the Mask plays.
- The end-of-run screen has a View deck button that shows the whole final deck as cards. Clicking a card in the list opens its full preview, as on the draft.

## v0.186.5: the Harvest Mother announces her Masks; Militia have Haste

"Harvest Mother needs to announce at the start of her turn what Mask she is wearing, and have an effect on the board for what happens, and an animation to start her turn with that mask and noise. Right now it's like, what is she doing?"

- At the start of each of her turns, once the "her turn" banner has gone, the board dims and the Mask rises over her, glowing in its colour, then comes down onto her face with a shockwave. Her eyes keep burning in the Mask's colour.
- A banner names the Mask (Mask of Fire, of the Flood, of Growth, of Shields, of the Gale, of Sand), says what it does, then what it did this turn ("3 tiles burst into flame"). It also says which turn of 2 it is and which Mask comes next. Each Mask has its own drawn face: horns and flames, fins and waves, antlers, a plumed crest, feathers, sun rays.
- Every tile and Unit it touches lights up: flames burst, tiles flood or wash to sand, healed enemies glow green with +2, enemy Units get a gold Shield, a gale streaks across the board and cuts your Units (-1), and a Scarab rises out of the sand.
- In her second phase all six Masks circle her and every effect plays at once.
- Sound: as she lifts the Mask, a low drone and a dissonant choir swell and land on a deep boom and a dark bell. Then each Mask has its own sound: fire roars, a wave crashes, chimes for growth, shields clang with a horn, wind howls, sand hisses.
- Her Units wait until the announcement is over before they move.
- The fight's goal line names her current Mask and what it does.
- Fix: the Mask of Fire did nothing on her first two turns. It burned only main-board tiles within 2 hexes of your Leader, and your Leader starts in its deployment zone. It now burns the board tiles nearest your Leader.
- Log wording: "3 enemies heal", "1 tile turns to Sand".

"Militia should have haste": Militia (the tokens from Muster the Levy) now have Haste, so they can attack the turn they arrive. Muster the Levy's text says "Two Militia (1/2, Haste)".

## v0.186.4: Harvest Run: see your deck while you draft; Rejoin room for co-op runs

"The draft, your deck so far, you should be able to click on it to see what your deck already has."

- In the starting draft, each card under "Your deck so far" can now be clicked. It opens in the card preview with its art, stats, keywords explained and how many copies you have. The preview only has a Close button, so nothing changes by accident.
- A new **View deck** button opens your whole deck as cards with art, cheapest first, with a ×2 badge on copies and a count of Units and Spells. Click any card for the full preview. It's on the draft and on the run's map screen.
- Escape closes the preview, then the deck view.

"Is there a reconnect button for Harvest Run?" Solo runs already save after every stop (Resume Harvest Run). Co-op runs could reconnect only while the same tab stayed open:

- A co-op run now saves its room code and this browser's seat in the room. Coming back to the run after closing the tab (Resume Harvest Run) rejoins the room straight away, in your old seat.
- When you're not connected, the partner line shows **Rejoin room**, and the "To battle!" waiting screen shows **Rejoin room ABCD** in place of the old dead end. If it can't get back in, it says why (for example, the room was closed).
- If the server restarted while you were away, rejoining reopens the room with the same code.

## v0.186.3: the Old God's Abyssal Reach strike plays on the board

"Old God needs an attack animation for the he can attack any enemy on water." When the Old God attacks, its eyes glow and a dark current runs through the water from the god to its target, so it's clear who is striking from across the board. The water under the target darkens and boils, a great tentacle with suckers rises out of it, curls and slams down with a shake and a burst of spray, then sinks back. If the target isn't on water, the tentacle lashes out from beside the god instead.

## v0.186.2: effects that repeat each turn now play on the board

"If they have recurring effects they should have animation for clarity."

- **The World Tree's Rootspread**, at the start of its owner's turn: roots creep out from the tree to each tile that turns to Forest, and those tiles flash and sprout saplings. Then poison spores drift from the crown to every enemy outside the Forest, and each one bursts with "Poison 2". Before, the tiles changed and a Poison icon appeared with no sign of why.
- **The Old God waking from Slumber:** the water around it darkens, two great eyes open, rings of spray go out and "Awake" shows over it.
- **Tideflow (Deluge Priestess):** a small wave rolls onto the tile she floods each turn, then splashes and ripples there.
- Test harness: each Finisher is now cast from its own faction's Leader. The demo panel has buttons for the repeating effects too.

## v0.186.1: Saga board effects wait for the close-up; the World Tree stands upright

- A Finisher's board effect now waits until its spell close-up has finished. Before, the close-up could open on top of the effect a moment after it had started.
- On the first Finisher cast after loading, the lasting World Tree could be drawn sideways. It is now upright on the first cast too.
- The lasting World Tree stays hidden while its growing animation plays, then fades in.

## v0.186.0: Saga Finishers play out on the board

"Give the saga cards effects on the board that give visual clarity." After a Finisher's spell close-up, its effect now plays out on the board itself, in the 2D board and the 3D view, so everyone can see what happened and where:

- **Legion's March:** golden shields lock into a formation line and chevrons light the way. The line marches hex by hex, with a stamp of dust and a shake at each step, while the real tokens wait faded until their shield arrives. Then every enemy it hit flashes.
- **The World Tree Awakens:** great roots run out to the farthest Forests and every Forest glows as the wave passes. A tree then bursts up on its tile, trunk, boughs and a crown of leaves, and **stays standing there** for as long as the World Tree lives.
- **Call of the Old God:** every water tile darkens and ripples, the nearest first. A vast shadow with tentacles rises beneath the god's tile, its eyes open, then it breaks the surface in a great burst of water.
- **The Burning Pact:** each Elder flares as a line of fire runs from one to the next, tracing the shape. Then every tile inside ignites, the centre first.
- **Heaven's Wrath:** the sky darkens over the board and flickers. Lightning strikes the first enemy, then leaps from enemy to enemy down the chain.
- **The Desert Reclaims (Duneborn):** a wave of sand rolls out from the Leader over every Sand tile. Each enemy on the sand is dragged down into a sinkhole, and an enemy Leader is blasted with sand.

Movement animation off, or the system's reduced-motion setting, skips the effects; the World Tree still stands on its tile. The other four Saga spells, and Duneborn's Great Sandstorm, come next. tests/saga-harness.js stages each Finisher on a local board for checking.

## v0.185.5: Karzul's flaming fist

- **Karzul: a flaming fist, then the pyres.** A fist of fire flies from him and slams into the target's portrait, where the damage lands. The fist stays there as a charred, burning brand with lava in its seams. Flames lick off it, cracks of light spread from it, and it glows hotter and throbs faster for about two thirds of a second. Then it bursts, and great pyres of flame erupt from the ground under the target, his painted magma among them.
- **New sound:** fire roars and whooshes in, then a heavy punch. The brand sizzles and crackles louder as it builds, then his eruption sound plays.

## v0.185.4: Oakheart's roots crawl, Seraphine chants, Darius leaves a cut

- **Oakheart: the roots crawl first.** Before his painted vines burst up, gnarled roots tear along the ground from him to the target. They crack the earth and throw up dirt as they go, and the ground swells under the target just before the vines. New crawl sound: a deep rumble of earth, creaking wood and crackling dirt. His vine-burst sound is unchanged.
- **Seraphine: a holy chant, then the beam.** She chants first, for about three quarters of a second. A halo crowns her, golden runes circle and rise, soft rays fall on her and light gathers in her staff. Then the beam comes down. A choir sings two swelling chords with a bell before the beam's sound.
- **Darius: a sword slicing air, then a lingering cut.** A sharp rising swish of the blade comes right before each blow. Each blow leaves a glowing golden cut across the target that hangs in the air after the arc has faded. The cut shimmers, sheds embers, then narrows and fades over about 1.5 seconds, with a faint ringing of steel.

## v0.185.3: Thalassa's strike is more watery

- **Thalassa's trident wave is wetter.** The painted wave sheds a wake of drops as it flies. As it lands, a curtain of spray is thrown up and crashes down in a great splash, foam rings spread from the impact and water runs down the target's portrait.
- **New sound:** a surge of rushing water with bubbles as it flies. The landing is a wave crash with a hiss of spray, then drops patter and water runs off.

## v0.185.2: Ondine's water blade sounds like water

- **More water slicing sound on Ondine's strike.** Water gathers with a gurgle as her blade forms. Each cut is a wet swish through the air, a sharp hissing slice and a splash with droplets pattering down. The last cut is a big wave crash with a shower of droplets.

## v0.185.1: Nyx'a's arrow, hissing snakes, Yusef's sand

- **Nyx'a's strike has more oomph.** A bow of light bends at her side and the string snaps. Then a heavy arrow flies with afterimages and lands with a bright flash, a jolt and flying splinters. It sticks quivering in the target's portrait while poison takes hold. Green veins creep out from the wound, her painted poison blooms from it, and bubbles boil up and venom drips off the shaft. A second and third sting follow, each with its own hiss and bubble sound. The arrow's hit is now a deep thunk.
- **Sehkara's snakes hiss more.** Each hydra head hisses as it rears, a sharp hiss comes right before every bite, and the last bite ends in a long angry hiss.
- **Yusef is sandier.** A thick stream of sand pours from him to the target and a sandstorm whirls round the glyphs. When the glyphs collapse, the sand bursts out in a heavy splash: grains thrown up and raining down, spray along the ground and a drifting dust cloud. New sound: a dry rushing pour with pattering grains, then a whump, a gritty spray and grains raining down.

## v0.185.0 — Card rarities

- Every card now has a rarity: Common, Renowned, Fabled or Legendary (data/rarity.js, from the draft in docs/rarity). Rarity is how rare a card is to find; it changes nothing in play. 23 Legendary, 60 Fabled, 113 Renowned, 180 Common. Cards in a starter deck are at most Renowned.
- Cards show their rarity everywhere they appear: in the hand, the deckbuilder grid and Harvest Run's draft, rewards and preview. Renowned has a silver band with corner brackets, Fabled a gold one, Legendary is more ornate: the faction's own metal with an enamel line inside it (royal blue for Humanum, so its gold Legendary stands apart from gold Fabled), a crest medallion with the faction emblem, a gem in each corner and a faction glow. These frames are still, so a full hand costs nothing extra to draw.
- The card panel in the deckbuilder shows the card in its full rarity frame; Fabled and Legendary cards there are living (sheen, faction motes, a tilt toward the pointer).
- The deckbuilder has a rarity filter next to the type and role filters, and card previews name the rarity.
- tests/rarity-draft.html is the review page for the draft: click a card to move it up a tier, Shift-click to move it down, then copy the changes.

## v0.184.3 — Your Leader as a living card in the deckbuilder

- In the deckbuilder, click your Leader's portrait (marked View) to show them in the card panel as a Legendary card: the faction's own frame (metal, ornaments, emblem medallion, runes, a light running round it), faction motes, a tilt toward the pointer, and the card plays through their poses (portrait, wind-up, strike, cast) with a slow crossfade.
- Under the card, "Watch the strike" plays the Leader's strike close-up against a rival Leader, with sound on for that one strike (your sound setting is put back afterwards).
- On a phone, or with the card panel hidden, the card opens in the preview box instead.
- New living-card.js holds the rarity frames from the test page, ready for card rarities later. Cards stop moving for players whose system asks for reduced motion.
- Test page (tests/rarity.html): faction-specific Fabled and Legendary frames for all six factions.

## v0.184.2: painted Leader strikes by default

- After the A/B, the Midjourney-painted strike effects are now what every Leader uses. The drawn ones stay as the fallback for the moment before the art has loaded, and `?strikeart=drawn` still shows them.

## v0.184.1: Leader strikes A/B (drawn vs painted) and the last three wind-ups

- All 12 Leaders now wind up before they strike: new Midjourney wind-up frames for Karzul (molten fist raised), Yusef (sand spiralling into glyphs) and Oakheart (empty-handed, roots tearing up; the old pick held a bow).
- Painted strike effects: 12 Midjourney effect paintings (golden crescent, falling holy pillar, wave and trident, water blade, poison cloud, thorned roots, wind X, lightning, fireball, magma geyser, three hydra heads, glyph sun). They keep each move's timing, charge-up, shockwaves, screen shake and sound; only the effect art changes. Black is keyed out when they load, so they sit on the close-up like light.
- Drawn stays the default. To see the painted ones: add `?strikeart=painted` to the address, or `CornLeaderStrikes.setArt("painted")` in the console.
- `tests/strikes.html`: A/B page. Play each Leader drawn (A), painted (B) or one after the other, or all 12 in a row, with sound.

## v0.184.0: Leader strikes

- **Every Leader has their own move in the battle close-ups** (new `leader-strikes.js`, drawn on a canvas over the close-up, scaled to the close-up speed setting):
  - Darius: a great golden arc cut with trailing sparks.
  - Seraphine: light gathers at her staff, a beam lances to the target, a sunburst blooms.
  - Thalassa: the trident drives forward, tines strike, water bursts out.
  - Ondine: a crescent blade of water flies across and slices the target.
  - Nyx'a: an arrow streaks across and the wound bubbles with purple poison.
  - Oakheart: roots crawl along the ground to the other portrait, then thorned vines stab up through it.
  - Zephyra: "a thousand cuts": the wind slashes the target over and over.
  - Voltaris: his staff crackles, the sky darkens, lightning strikes the target three times.
  - Malgrith: a tide of flame creeps across, swirls in, and explodes.
  - Sehkara: a sand-gold serpent lunges out, jaws wide, and bites.
  - Karzul: he slams his fist down, a molten crack races to the target, and magma geysers erupt under it.
  - Yusef: a sandstorm and glowing glyphs circle the target, then collapse into a sun-disc blast from the sky.
- Moves hit hard: each charges up before release, lands with a shockwave burst, and shakes the screen on every blow (no shake with reduced motion). Sehkara strikes with three hydra heads in turn; Thalassa drives a great golden trident behind a rolling wave; Darius cuts a golden X.
- Each Leader's move has its own synthesized sound: a charge-up, then an impact on each blow (sword clang, thunder, splash, explosion, bite...).
- The damage number and flash now wait for the move to land (the arrow to arrive, the roots to reach the target).
- Moves play on counter-attacks (mirrored) and on spells with targets; a spell with no target keeps its colour sweep so the card stays readable.
- Wind-up frames (Midjourney) for Seraphine, Thalassa, Ondine, Nyx'a, Zephyra, Voltaris, Malgrith and Sehkara, shown for a beat before the strike (Darius had his in v0.183). Oakheart's came out holding a bow, so he has none yet.
- Nyx'a's attack pose redone with her longbow to match her arrow.
- Repainted poses get a version query so the 7-day art cache serves the new picture.

## v0.183.0 — A bolder bot, a fairer Heartland, and a run-playing test

- **The bot presses an attack.** It counted Health the same on both sides, so an even trade scored
  exactly zero and it only attacked when it could see a kill; in Harvest Run sims both armies stood
  side by side for 8+ turns. Damage dealt to enemy Units now counts a little extra (most for the
  Rusher), so it trades blows; a bad trade still scores below zero.
- **Harvest Run enemies keep their own style.** They used whatever personality the player last picked
  in Versus Bot (a saved "Warden" made every warband sit back). Warbands now always play as Rushers;
  the Quarry in a Hunt plays as a Tactician.
- **Hold the Heartland:** no march on the enemy's first turn. A fresh wave could walk 2 hexes and march
  1 more, reaching the Heartland before you could block it.
- **Oakheart's cast pose** is repainted: he faces you, roots erupting in front of him (the old one
  showed his back).
- **Darius winds up** before he strikes in the battle close-ups (a test of a wind-up frame; other
  Leaders strike straight away for now).
- **Tests:** tests/harvest.html plays a whole Harvest Run with the bot on both sides and lists every
  fight (flow check: stuck screens and errors). tests/rare-cards.html shows three looks for animated
  higher-rarity cards (Foil, Living art, Mythic) for a pick.

## v0.182.1 — The last three Leader poses

Voltaris, Sehkara and Yusef now have their attack and cast poses too (Midjourney), so all 12 Leaders
in use switch to a painted pose when they strike or cast in the battle close-ups.

## v0.182.0 — Leader poses in the battle close-ups

Leaders now act in their close-ups. Each Leader in use gets a painted attack pose and cast pose
(Midjourney, using their own painting as the character reference): the panel opens on their usual
painting and switches to the pose as they strike or cast, mirrored when they stand on the right.
Each Leader also has a signature strike drawn over the target: Darius's gold sword arc,
Seraphine's sunburst, Oakheart's roots, Nyx'a's venom slashes, Thalassa's wave, Ondine's
whirlpool, Malgrith's fire arc, Karzul's magma burst, Zephyra's gale, Voltaris's lightning,
Sehkara's hydra strikes and Yusef's sand glyphs.

9 of 12 Leaders have their poses so far; Voltaris, Sehkara and Yusef have their strikes and will get
poses once more Midjourney time is available.

## v0.181.3 — A sunken field and ancient stones

- The 2D field now sits sunk into the stone tablet: the stone around it has a dark cut edge and a
  lit rim, and throws a soft shadow onto the outer tiles (deepest from the top-left).
- The unused stones around the field (2D and 3D) are now very old: cracked and chipped, with dust
  settled in the cracks and grooves, carved with worn runes. Some carry a faded faction emblem in
  a ring of runes: the emblem of the faction whose band emblem they sit nearest. 16 stone faces,
  drawn once and shared by both views.

## v0.181.2 — The stone tablet comes to the 2D board

The 2D board now sits on the same stone tablet as the 3D board: the carved band of runes with the
six faction emblems, a lip of laid stone with corner stones, and plain stone hexes carrying the
grid out to the band (a shade darker than the field, so the playable tiles stand out). It fits
every board size, 2 to 6 players. The tablet's carved face is drawn by the same code in both
views (board3d.js tabletFace), built once per board shape.

## v0.181.1 — Online moves are about 6 times smaller

Every online move sends the whole game state. Measured in a real match: 21.7 KB at turn 7 and
30 KB by turn 13, and half of it was the action log sent twice (the visible log is just the last
120 lines of the full log).
- The visible log is no longer sent; each screen rebuilds it from the full log.
- The server now compresses WebSocket messages (permessage-deflate; browsers agree to it on their
  own). Together: 3.5 KB at turn 7, 4.4 KB at turn 13, and less still between moves that share
  most of their state.
- Server tests: the test clients now send the game version, as a real screen does. Two tests
  failed when the server finished reading its version before a test's first message.

## v0.181.0 — Harvest Run: base decks, faction Patrons, a fairer Witch, sharper Skirmishes

- **Base deck.** Every run starts with a fixed 8-card base deck from your Leader's own deck (cheap,
  plain cards, at most 2 copies). The 12 draft picks go on top: 20 cards, so a fight's deck lasts
  about twice as long.
- **Your faction's Patron.** After the draft, before the first fight, your faction's patron appears
  (the Divine Rite, the Old God of the Deep, the World Tree, the Elder Daemon, the True Seraph, the
  Faceless Eroded One) and offers 3 of 9 Blessings; tap one to look, tap Take to confirm. Each
  co-op player gets their own. Blessings: Full Granary (+25 Kernels), Hardy (+3 max Health),
  Anointed (Enchant a card), the Patron's Champion (1 of 3 cost-4+ cards), A Lighter Pack (remove
  up to 2 cards), Early Sight / Early Spring / the Patron's Mercy (Act 1: +1 card / +1 Mana /
  heal 2 after a win), Friend of Merchants (Merchant 25% cheaper). Your Blessing shows in the
  status bar.
- **The Hedge Witch** charges 15 / 25 / 35 Kernels by act (was always 30), and offers "A little
  remedy": heal 3 for 10 Kernels.
- **Skirmishes** (plain Rout fights) have no War Standard: the warband is all there is. It's a
  Brute, an Archer and a Skirmisher (then random Units), and both sides start with 1 more Mana.

## v0.180.10 — Harvest Run: skirmishes on the Small board

A Skirmish (plain Rout fight) is always fought on the Small board (radius 3), whatever board size
the run uses, so the warband is in reach from the first turn. Other fights keep the run's size.

## v0.180.9 — Harvest Run: Rout fights are quick skirmishes

Plain Rout fights were long (playtest: early co-op fights "took ages"): the enemy kept calling in
Units from a 10–14 card deck, so "every enemy Unit" never ran out, and its War Standard sat at the
far end of the board. Now a plain Rout fight is a Skirmish, like a roguelike's hallway fight:
- The warband is on the board from the start: 3 Units (+1 per act after the first, +1 for an
  ambush, +1 in co-op), placed mid-board, 4–5 tiles from your zone, so it closes in at once.
- It calls in no more Units (a few Spells only). Cut down every Unit and the fight ends straight
  away. Destroying the War Standard still wins too.
- Elite fights and the other objectives are unchanged.
- The fight's opening log line no longer shows raw <b> tags.

## v0.180.8 — Bot attack arrows off by default, with a toggle

The bot's red dashed attack arrows are now off by default. An "Arrows" button on the board's
overlay bar (shown in games with a bot) turns them on and off; Settings has the same switch.

## v0.180.7 — Crisp tiles with heights, Mana Wells on Plains, Strain online

- 2D board: Crisp is the new default tile look: paintings with hard hex edges and stronger colour,
  plus the original heights again (walls between levels, standing trees, raised mountains). The
  soft v0.171 look is still there with `?tilestyle=soft`.
- Mana Wells always start on Plains: Water, Forest, Sand or Mountain under one is cleared when the
  match starts (playtest: Water spawned under a Well). A Flood later in the match still counts.
- Online: the card option bar (Strain, Empower, Recycle…) syncs itself, so a click there no longer
  starts a second, clashing sync that undid the toggle (playtest: "clicking Strain does not work").
- New rules test (122); screen baseline updated for the new tiles.

## v0.180.6 — Holyfire fires on a Grace overheal

With Seraphine's Grace, healing a full-Health Unit counts as healing (it overheals for +1/+1), but
Holyfire only counted Health actually restored, so a full-Health Paladin's Slayer heal burned
nothing (playtest). Under Grace, Holyfire now burns for the heal's amount. New rules test (121).

## v0.180.5 — Action feed wraps, no stray Victory screen in Harvest Run, tile style test

- The action feed wraps long lines instead of cutting them off with "…" (playtest: you could miss
  what happened). Screen baseline updated for the taller feed.
- Harvest Run fights no longer show the match's Victory screen (the run has its own reward
  screen), and any Victory screen closes when a new game begins (playtest: it was still up when
  the next co-op fight started, and you had to press Back to the board).
- 2D tile style test: `?tilestyle=soft|crisp|framed|flat` (or localStorage `cornTileStyle`).
  Soft, the current look, stays the default. tests/tile-styles.html and docs/tile-styles/ show all four.

## v0.180.4 — Snappier online play, shared Mana Wells, Seraphine heals herself

- Online: after a move you can keep playing at once. Board clicks used to be blocked until the
  server confirmed the last move (about 0.2 s or more from Europe), so selecting the next Unit or
  moving again was dropped; a quick second move was even undone. Moves made meanwhile now wait in
  line and go as soon as the server confirms (playtest: "lag on unit selection and move").
- Co-op and 2 v 2: a Mana Well held by an ally gives every player on that team +1 Mana.
- Seraphine's Benediction now counts her too: she heals herself when she is one of the two most
  hurt within 2.
- The hover card calls a teammate's Unit "Ally", not "Enemy".
- New rules tests (120).

## v0.180.3 — Threat arrows only flag Units the enemy can really reach

The bot's red dashed attack arrows (and the Danger overlay, which reads the same threat data)
flagged Units one tile out of reach. The reach check let an enemy spend all its AP walking and still
attack, but attacking costs 1 AP: a Move 2 Unit reaches 1 step plus its range, not 2. It now keeps
1 AP for the attack. New rules test (118).

## v0.180.2 — Choose X for X Spells

X Spells (War Council, Crushing Tide, Lifebloom) no longer always spend all your Mana. While one is
selected, a picker above the hand sets X from the printed minimum up to all your Mana (− / +, Min,
All) and shows what it will do ("Deal 3 damage · keeps 2 Mana"). It starts at all your Mana, as
before, so leaving it alone plays the card the old way. Mana you keep carries over as usual. The bot
still spends all. The log now says what was spent ("for 3 Mana (X = 3)"), not the printed minimum.
Card text and the glossary say "spend X Mana". New rules test (117).

## v0.180.1 — Triangle start zones on Medium Harvest Run boards

On Medium (radius 4) Harvest Run boards the start zone is the usual 3/2/1 triangle again, half a
hex off the centre line, not the 7-hex cluster from v0.173.1. The cluster touched the board with
only 2 tiles, which bottlenecked Units coming in (playtest, worst in co-op with two Leaders in it);
the triangle touches it with 3. The enemy's zone is its mirror through the centre. Small and Large
boards are unchanged.

## v0.180.0 — Keyword help in every card viewer, co-op run fixes, faster redraws

**Keyword help wherever you look at a card.** Harvest Run's draft, rewards, Merchant and deck picks,
Draft mode, Foresight and the Deck/Graveyard window now list every keyword on the card with its
rule, including keywords the text only names (Breaker Wave's Push, Thunderclap's Stun, Arc Bolt's
Chain). Keyword words in their rules text are underlined and show their rule on hover, as in a match.
Deckbuilding already did this; all viewers now share one helper (`CornTileLanguage.keywordRows`).

**Co-op Harvest Run.**
- "Close room" in a co-op run ends the run for both players and returns both to the main menu
  (before, the run stayed stuck on a dead board, even after a reload).
- A co-op run with no room behind it opens the "To battle!" screen, which now has Main menu and
  Abandon run buttons, not the old board.
- On the 3D board, clicking a tile or Unit (on or off your turn) shows the right tile in the tile
  panel. It was worked out from the hidden 2D board, so it showed the wrong tile or none.

**Faster redraws** (screen tests 335 → 297 ms in total; a bot turn 478 → 438 ms of redraws):
- The tile-language ground was rebuilt twice per redraw (its cache missed on the board angle);
  it is now kept, cutting about 3,600 SVG elements created per redraw.
- Nothing measures the page in the middle of a redraw any more: the hand card height, the Leader
  banners and the tile panel are placed on the next frame, and the overlay bar checks the setup
  screen's class instead of its layout.
- Labels on a sideways board are turned upright once per redraw, not after every board layer.
- Screen tests skip the timed turn banner, which they caught or missed depending on load time.

**Removed** (in the commit before this release): the old chain of 70 per-version match-log
exporters and code only they used, about 4,900 lines of `game.js`. The export buttons use the
match-log export.

## v0.179.0 — Screen tests, and the board stops moving house

A redraw now takes about 16–17 ms, down from 23–24 ms in v0.178.0 (measured by the new screen tests on a fast Mac). Nothing should look or play differently: the new screen tests check that across 12 scenes.

- **New: screen tests** (`tests/screen.html`, run like the rules tests). They play a fixed, seeded script of 12 scenes in the real game: 2-player hotseat, selecting and moving, hand cards, both turns, a narrow window, an upright phone-sized window and a 4-player match. For each scene they check every visible panel's position, size and text, the board's contents and the Command Rail order against a saved baseline, and time the redraws. They also time a whole bot turn.
- **The board stays put.** On every redraw, three old layout layers (v0.77, v0.80, v0.81) moved the whole board (about 5,700 elements) between two containers and back, twice. Now each leaves it alone when it is already in the board area.
- **No layout read for piece angles.** The board pieces worked out their on-screen angle with a call that forced the browser to lay out the page mid-redraw; it now reads the angle from the board's own rotation.
- **Hidden panels skip their work.** The old leader bars, the old unit inspect panels and the side info panels were rebuilt on every redraw while hidden (one of them three times). They now update only when they can be seen, and both layout switches redraw as they change.

## v0.178.0 — Leaner redraws

A redraw now takes about 26 ms, down from 41 ms in v0.177.0 and 29 ms in v0.177.1 (measured on a fast Mac). Nothing should look or play differently.

- **The Command Rail and hand stay put.** On every redraw, the old v0.74–v0.76 layout code moved every rail section and the hand panel into its old containers, and the v0.77 layout moved them straight back: about 800 elements re-parented twice per redraw. The old code now runs only until the current layout exists.
- **The painted ground stays in the board.** The painted tiles and their clip paths, and the stone ground, are kept between redraws instead of being thrown away and put back.
- **No work for hidden panels.** The retired threat panel no longer works out every tile's threats (four times per redraw) for a panel that is always hidden. The card preview is only rebuilt when it shows a different card (it was rebuilt up to seven times per redraw).
- **Fewer page-wide restyles.** Old layout classes are no longer added to the page and removed again on each redraw.

## v0.177.1 — Faster redraws

Every action redraws the board. On a fast Mac a redraw took about 41 ms; it now takes about 29 ms.

- The painted tiles (about 3,300 SVG pieces with their clip paths, masks and gradients) were rebuilt on every redraw. They are now built once and reused until something they show changes: terrain, flood, fire, Encampments, who holds a Mana Well, the Heartland, or the board's turn.
- Tile emblems found each hex's centre by measuring it (getBBox), which made the browser lay the board out again for every hex. The centre now comes from the hex's own corner points, and the board's angle is measured once instead of once per hex.
- The Heartland edge's glow animation is off. Another style already held it at full strength, so it changed nothing on screen but still made the board repaint.

## v0.177.0 — Spell close-ups, preview-and-confirm picks, room buttons fix

- **Spell close-ups.** When a spell is cast, the caster's painting comes in on the left, the spell's card art flips up in the middle with its name, cost and text, and the targets come in on the right (up to four). A beam in the caster's faction colour lands on them and shows what happened: damage numbers and Health drain, "+N" healing, kills, new keywords and statuses, Attack and max Health gained. A spell on the land (fire, flood, sandstorm) sweeps its colour across instead.
  - Big spells always play: any spell costing 5 Mana or more, and any spell that kills a Unit or damages a Leader. Smaller spells follow the Battle close-ups choice ("All attacks" shows them all, "My attacks…" shows yours).
  - Settings → Board → **Spell close-ups** turns them on or off, separately from battle close-ups. A spell that picks a second target ("Heal (2) twice") plays one close-up, not two.
- **Fix: "Back to room" and "End game & close room" in the Command Rail couldn't be clicked.** The open Turn Actions panel sat under the Action Feed, which caught the clicks. Open rail sections now sit on top. "Back to room" also no longer shows mid-match, where it did nothing.
- **Foresight: preview, then confirm.** Clicking a card now shows it large with its full text and keywords (and in the Card Preview); "Take this card" (or a second click, or Enter) takes it. Before, the first click took it.
- **Harvest Run: preview, then confirm, for picks you can't undo.** Removing a card (camp or Merchant), Mill, copying a card, and choosing which card gets an Enchant now preview the card with the result spelled out ("Remove it for 75 Kernels", "Enchant it: Shieldbearer") before anything happens. Oaths take a second click to confirm.
- Also ships the server fix from after v0.176.1: missing files are sent with "don't cache", so a CDN never keeps a 404 from mid-deploy.

## v0.176.1 — Cache fix for battle close-ups

- New version number so browsers fetch the battle close-up script at a fresh address: during the
  v0.176.0 rollout the CDN briefly cached a "not found" for it.
- The server now marks "not found" answers as not cacheable, so this can't happen on later deploys.

## v0.176.0 — Battle close-ups

- **Attacks now get a short close-up, in the style of turn-based tactics games.** When an attack
  lands, the screen dims, the attacker's painting slides in from the left and the defender's from the
  right, the attacker lunges, and the hit lands with the attacker's faction effect: gold sparks for
  Humanum, spray for Nereids, leaves for Elphin, embers for Daemons, feathers for Sylphs, sand for
  Duneborn. The damage pops up and the defender's Health drains. A counter-attack plays back the other
  way, and a kill burns the loser's painting away. A blocked hit shows "Blocked".
- It takes about two seconds and follows Settings → Animation speed. Click, or press Space or Escape,
  to skip it and anything queued behind it. Against the bot or online, the other side's attacks play
  faster.
- **Settings → Board → Battle close-ups:** Kills and Leader hits (the default, so the big moments
  stand out and turns stay quick), All attacks, My attacks and my Leader, or Off. Close-ups never play when Movement animation is off, or under a full-screen menu.
- Fix: the hit effects and close-ups now recognise attacks by Reactive Sentinel, whose name begins
  with the word the log uses for reactive attacks.
- Built from the card paintings, so it covers every card. 3D animations for Leaders only may follow.

## v0.175.0 — Faction story for the whole Harvest Run, and a faction ending

- **Each faction's story now runs through every act.** The Act 2 and final-act slides follow on from
  your faction's opening instead of the shared text, each with new Midjourney art:
  - Humanum: The Straw Legion, then The Standard in the Storm
  - Nereids: The Bells Beneath, then The Dry Heart
  - Elphin: Rings in the Field, then The Last Grove
  - Daemons: Ashes in the Rows, then The Hungry Storm
  - Sylphs: Caged Winds, then Into the Eye
  - Duneborn: Sand Under the Soil, then The Buried Sun
  The text names your Leader. The boss slide after each still comes as before.
- **Winning a run shows your faction's own ending.** The won screen opens with the faction's
  epilogue art, title and a short ending (The Wagons Roll Home, The Tide Returns, Green Again, The
  Pyre Answers, The Wind Comes Home, The Sand Remembers), then your score, unlocks and code as before.
  A lost run is unchanged.

## v0.174.0 — Faction openings for Harvest Run, and the board sleeps under menus

- **Every faction starts its Harvest Run with its own story.** The first slide now gives your
  faction its own reason to ride out, with new Midjourney art for each. All six threads lead to the
  Harvest Mother, who wears all six factions' faces:
  - Humanum: The Empty Wagons
  - Nereids: The River Runs Backward
  - Elphin: The Wood Grows Husks
  - Daemons: The Pyre Bends
  - Sylphs: The Dead Calm
  - Duneborn: Corn in the Dunes
  The slides after it are shared, as before.
- **The board no longer shows or runs behind full-screen menus.** These menus now hide the board
  and pause its animations: the title screen, Versus Bot / online setup, Decks, Harvest Run,
  Puzzles and How to play. The 3D board stops drawing too. Before, the board showed through the
  see-through menus, and its Mana Well pulses (and the 3D board, if switched on) kept the browser
  repainting under every menu.

## v0.173.1 — Centred Harvest Run start zones

- On Harvest Run boards the start zones sat off the middle row: yours low on one side, the enemy's high
  on the other. Each zone now sits on the board's centre line.
  - On radius 3 boards the 3/2/1 zone slides straight in.
  - On radius 4 (the default and daily run) and radius 6, a 3-wide row can't be centred, so the zone
    is a 7-hex cluster with the Leader starting in its middle.
- Normal matches (radius 5) are unchanged.

## v0.173.0 — Stone UI, part two

Two more Midjourney pieces in `assets/ui/`: a card back (carved slate, a gold ear of corn in a hexagon)
and an empty graveyard niche (a carved recess with a withered corn stalk).

- **Card back** on your deck pile, in place of the striped "CORN DECK" placeholder.
- **Empty graveyard** is a carved stone niche instead of a dashed box.
- **"Your turn" call** sits on the slate plaque, with the faction emblem and a portrait ring in the
  faction's metal.
- **Versus Bot / Start Match:** stone panels, the opponent picker in a stone frame with faction-metal rings
  on each portrait, stone buttons, and Start Match as a slate plaque.
- **Victory screen:** Rematch is a slate plaque; the other buttons are stone.
- **Small controls:** the Round box, Log and full-screen buttons, and the Overlay buttons are stone.
- **End Turn glow** on your turn is now clearly visible (a slow gold pulse; steady if reduced motion is on).
- **Harvest Run fight box** sits under the enemy Leader's banner instead of covering it, in a stone frame.

## v0.172.0 — Stone UI

The look of the 3D stone tablet carried into the menus and the match screen, with new Midjourney art
(a pale and a dark tiling stone, and a carved slate plaque with a gold inlay, in `assets/ui/`).

- **Main menu:** the six faction buttons are carved stone medallions with each faction's emblem (the
  same marks as on the 3D tablet), ringed in the faction's metal. The mode cards have a carved stone rim
  and the links at the bottom are stone buttons.
- **My Decks:** the official decks are grouped by faction under an emblem header, each deck in its
  faction's colour with a ringed Leader portrait. Stone buttons throughout.
- **In a match:** End Turn, Mulligan and the 3D buttons are carved slate plaques; End Turn glows on your
  turn. The 3D buttons sit beside End Turn instead of floating on the board. Leader portraits are ringed
  in their faction's metal with the faction emblem by the name, the Leader banners are stone, and the
  card preview has a carved rim.
- **Quieter board:** water and flood tiles show a small "−1" instead of "−1 AP" until you select a unit;
  then the full label comes back.

## v0.171.1 — Bolder Mana Wells, solid stone edges

- **Mana Wells (2D)** are bigger and easier to spot: a taller stone well with standing stones
  and glowing runes, a larger gem with a halo, a purple glow round the tile and a heavier rim.
  The "+1 Mana" label sits below the well, and the old small "+1" marker is gone.
- **3D board:** the stone hexes at the edge are now cut to shape and solid, with worn bevelled
  edges, instead of looking hollow, and every stone has its own cracks, lichen and shade.
- New tile and Three.js files keep their addresses between versions, so they stay cached.

## v0.171.0 — Painted board tiles and the 3D stone board

**New board look (2D).**
- Every terrain has a clear colour with a painting laid over it, in four variants picked per
  tile, and soft blends where terrain changes. Forests, water and plains are brighter.
- Burning tiles glow with embers and flickering flames. Flooded tiles are light blue with reeds.
- Mana Wells are back to the commanding purple tile with a gold rim, now with a raised stone
  well, a glowing pool, a beam of light and a floating gem.

**3D board (test).** Off by default: Settings → "3D board (test)" or the button at the
bottom-left of the board. The rules are the same.
- The board sits on an old stone tablet: stone hexes carry the grid out to a carved band of
  runes with the six faction emblems, inside a lip of laid stone blocks, in a cornfield.
- Corn, forests, mountains, floodwater and fire in 3D, and a stone Mana Well with a purple pool.
- Side-on view with your Leader on the left, so the board fills the screen; the **View** button
  switches to the view from behind your Leader.
- Units show as painted standees. 3D figures are on hold.

## v0.169.1 — Look before you pick in Harvest Run

- In a Harvest Run, tapping a card in the starting draft, a card reward or the Merchant no
  longer takes it straight away. The card lights up and opens in a preview: art, stats, its
  text, every keyword explained, and how many you already have. Press **Add to deck** (or
  **Buy for N Kernels**), or tap the card again; **Back** or Esc puts it down. Enter confirms.
- On wide screens the preview sits on the right; on narrow screens it slides up from the bottom
  (a fuller phone pass comes later).

## v0.169.0 — Co-op Harvest Run

Play a Harvest Run with a friend online. In Harvest Run, open **Play with a friend**: one
player hosts and gets a four-letter room code, the other enters it.

- **Your own run, one map.** Each player has their own Leader, starting draft, deck, card
  rewards, Kernels, Merchant, Enchants and Oaths. The host picks the board size, run length
  and difficulty. Heat and starting bonuses are off in co-op.
- **Route by vote.** On the map, both players tap the stop they want (you can change your vote).
  The same pick: you go there. Different picks: a coin flip between the two decides, and both
  screens say what each of you picked. If your partner is still in a shop or choosing a card,
  the map says so and waits.
- **Fights: both of you against one tougher enemy.** You share the bottom zone and take turns
  P1 → P3 → enemy. The enemy has half as much Health again on its War Standard and Bosses,
  2 more Units at the start, 1 more Unit per Heartland wave, a bigger deck and 1 more Mana.
- **Revive.** If your Leader falls, your partner fights on. Win the fight and you come back at
  a quarter of your Health. The run ends only if both Leaders fall in the same fight (or an
  objective is lost, as in solo runs).
- Co-op maps leave out the Ambush event (it starts a fight from one player's screen).
- A reload mid-run brings the run straight back, and a reload mid-fight rejoins the fight.
- Server: run messages between the two players, and the host may start the run's next fight
  once the last one is over.

## v0.168.2 — Look before you pick (draft)

- In a draft, tapping a card no longer adds it straight away. It is highlighted and shown in
  full in a preview on the right (art, stats, every ability explained, its archetype, and how
  many you already have), with **Add to deck** and **Back**. Leaders work the same way
  ("Lead with …").
- Tapping the highlighted card again also confirms it. Keys 1–3 select, Enter confirms,
  Esc backs out.
- On a phone the preview slides up from the bottom of the screen.

## v0.168.1 — More room on phones

**Phone held upright** (after "Play anyway", and narrow browser windows):
- The top bar is gone. The Leader banners on the board already show both Leaders; the two
  Leader cards in the bar had been squeezed into slivers at the screen edges.
- The board is sized to the screen height as well as its width, so the board, End Turn and
  the whole hand fit on one screen, on short phones (667px) too.
- The hand's header is one row. A small ◐ button opens the overlay choices (Auto, Danger,
  Unit, Both, Off, Layers). The deck and graveyard are slim tiles, so about three cards show at once.
- The tiny combat-forecast box under the board is hidden. Full screen sits beside End Turn
  instead of on top of the opponent's banner.
- Picking a card no longer scrolls the page down to the card preview, taking the board off screen.
- With 3 or more players, the seat strip is one scrolling line above the board. The large
  Leader cards that covered the board are hidden (the strip shows each Leader's Health),
  and the board fills the width.

**Phone held sideways:**
- Compact Leader banners in the board's corners, and a slimmer side panel.
- A tap on the lowered hand raises it, and that tap does nothing else (it used to open the
  Mana or deck pop-up). Picking a card, or tapping outside the hand, lowers it again, so the
  whole board is free to choose where the card goes. "Keep hand up" still keeps it raised.

## v0.168.0 — Co-op: 2 v 2

- **Teams.** With 4 players, Match Setup has a new **Teams** choice: *2 v 2: Players 1 & 2 vs
  Players 3 & 4*. Teammates sit side by side on the board. Any seat can be a bot, so you can
  play with a bot partner, or with a friend against two bots.
- **Online co-op.** Create a room with *Co-op: 2 players vs 2 bots*. A friend joins with the
  code, and you both face two bots, run from the host's browser.
- **Team rules.** A teammate is never an enemy: you can't attack their Units, enemy Spells
  can't target them, and splash damage (Cleave, Pierce, blasts, slams, burning) spares them.
  Your own "your Units" effects still only touch your own Units. A fallen Leader is out, but
  their partner fights on; the match ends when one team has no Leaders left.
- The seat strip shows each player's team. The victory screen names both winners, and both
  teammates see Victory.
- Bots play as a team: they don't take their partner's Wells and count a teammate's win as their own.
- This is groundwork for co-op Harvest Run.

## v0.167.4 — What AP means, on hover

- Hovering any "AP" label (unit panels, the selected-unit card, the AP numbers on the board)
  explains it: Action Points, spent 1 per tile moved (2 for Water) and 1 per attack, refilled
  each turn. The keyword glossary has an "AP (Action Points)" entry too.

## v0.167.3 — Random bot opponent

- **Random opponent.** A 🎲 Random tile leads the "Choose your opponent" gallery. With it on,
  a random opponent (any Leader except your own) is picked each time you press Start, so you
  find out on the vs screen. The choice is remembered; picking a named opponent turns it off.

## v0.167.2 — Full screen from the main screen

- A "Full screen" button in the top-right corner of the main screen. The F key still toggles full
  screen anywhere. Browsers that can't go full screen, such as Safari on iPhone, don't show the button.

## v0.167.1 — Watch rooms whose codes have digits

- Watching a room now works with codes that include digits (such as 23BU). Before, the code was cut
  down to its letters and the room couldn't be found.

## v0.167.0 — Bot intents, puzzles, collection, unlocks, spectators, replays

- **See what the bot will hit.** On your turn, red dashed arrows show each attack the bot's
  Units could make next turn, with the damage, and a ☠ when it would kill. Settings turns it off.
- **Puzzles.** Four one-turn challenges, each about one rule: Around the Shield (Shield facing),
  Through the Guard (Taunt), Call the Flood (Water and Flood) and Both Wells (Mana Wells). Open
  them from the title screen or Settings. Each has a hint, and solved puzzles are ticked.
- **Harvest Run card collection.** Every card you're offered in a run is marked as seen.
  "Card collection" on the Harvest Run screen shows each faction's cards, with unseen ones as "?".
- **Harvest Run unlocks.** Six things to earn across runs: two Enchants (Plated: +1 Armour;
  Quick: Haste), two Oaths (Bulwark: your Leader has Armour 1; Hearth: camps heal 15% more) and
  two starting bonuses (Full Purse: 30 Kernels; Seasoned: +2 max Health). The unlocks panel shows
  what each needs. Daily runs and friends' run codes use none of them, so everyone plays the same run.
- **Watch an online match.** Type a room code and press Watch (next to Join Room), or open
  `?watch=ABCD`. Spectators see the board and the log but no one's hand or deck, and can't act.
  Players see how many are watching.
- **Replays.** Match logs now record the board at the start of every turn. "Watch replay" on the
  end screen, or Settings → "Replay a match log", steps through a match turn by turn with that
  turn's log lines. Older logs show the final board and the full log.

## v0.166.0 — Brutal bot, shareable runs, emotes, tips, phone layout, accessibility

- **Brutal bot.** A fifth difficulty: it looks 4 steps ahead, keeps more plans open, checks
  more of your replies and thinks longer (a turn takes about 6 seconds). Its Leader also starts
  with 2 more Health. Harvest Run offers Brutal too (without the extra Health).
- **Shareable Harvest Runs.** The map and the end screen show a run code with a Copy button.
  "Play a friend's run" on the Harvest Run screen takes a code and starts the same run: same
  Leader, map, fights and card offers. Heat is capped at what you've unlocked.
- **Online emotes.** A 💬 button during online matches: Greetings, Good luck, Well played,
  Thanks, Oops, Let me think, plus your Leader's two lines. No typing, at most one every 2.5
  seconds, and you can mute the other player's emotes.
- **Tips the first time.** Short tips appear once, the first time each comes up on your turn:
  Mana Wells, Shield facing, Taunt, Flood, Cloak, Stun, the Heartland and the glossary. "Hide
  all tips" or Settings turns them off; turning them back on shows them again.
- **Phones held upright.** The board turns upright and fits the screen with your whole deploy
  zone visible. The Leader banners shrink into the board's empty top corners, the unit-info
  panels no longer cover the hexes, and the Combat Forecast and End Turn sit in a strip under
  the board. Turning the phone sideways goes back to the full layout.
- **Easier to read** (Settings): terrain symbols on every tile (♣ Forest, ≈ Water, ≋ Flood,
  ▲ Mountain, ∴ Sand) so tiles don't rely on colour, and larger text in the panels, cards and
  menus.

## v0.165.1 — Rematch button first

- On the online end screen the host's Rematch button now comes before "Back to room".

## v0.165.0 — Named opponents, settings, music, glossary, daily run, turn timer

- **Named opponents.** With "Play against bot" on, Match Setup shows a gallery of the 12 Leaders.
  Picking one sets the bot's faction, Leader, deck and play style (Warden, Tactician or Rusher),
  and they talk a little during the match.
- **Smarter bot.** Before it moves forward, the bot counts what the player could hit next turn
  and avoids leaving Units where they would die for nothing.
- **Settings menu** (title screen, Match Setup, and the sound button in a match): sound effects
  and music on/off and volume, movement animation and its speed, the End Turn reminder, and
  How to play.
- **Music**, generated in the browser like the sound effects: a theme for the menus and one for
  each faction.
- **Keyword glossary**: every keyword, status and terrain rule, searchable. Open it from
  Settings or press `?` anywhere.
- **Harvest Run score and history.** The end of a run shows a score breakdown (Heat multiplies
  it), your best score, and your last 15 runs.
- **Daily run.** Once a day everyone gets the same run: the same Leader, map, fights and card
  offers. It shows your best score for the day and doesn't unlock Heat.
- **Turn timer** (optional, in Match Setup's Rules): 60 seconds to 3 minutes. When time runs
  out the turn ends; online, the active player's own game ends it. Bots are never timed.
- **Rematch online.** The host gets a Rematch button at the end of an online match: everyone
  goes back to the room and the same match starts again once all seats are ready.
- Art backdrops behind Match Setup, the online waiting room and My Decks.
- New region art now loads with a version number, so a stale cached copy can't hide it.

## v0.164.0 — Harvest Run regions and War Standards

**Harvest Run**
- The act map is painted in regions: Cornfields, Highlands, Waterlogged, Deepwood and
  Dunes. Every stop belongs to one, so the roads cross different country, and a fight is
  played on its region's ground: Highlands boards are mountainous (narrow lanes),
  Waterlogged ones full of Water and Flood, Deepwood heavy with Forest, Dunes sandy.
  The road between the players is always kept open. Later acts lean towards harsher
  country. A key under the map says what each region does; stop names show the region.
- Runs saved before this update get regions too.
- Each faction's warband fights under its own War Standard, with new art.

**Cards**
- Hydra Hatchling has Haste, so hatchlings can attack the turn they hatch.

**Board**
- New terrain preset "sandy" (used by the Dunes): Sand instead of Water.

## v0.163.0 — Smarter bot, match start and end screens, cleaner setup

**Bot**
- Values only the Mana that will carry over, so it no longer ends turns holding Mana and
  playable cards. Utility and terrain spells now beat doing nothing.
- Goes for the Mana Wells: holding a Well is worth more than standing next to it, one Unit
  walks to each Well early, and Units stop hugging their Leader when nothing threatens it.
  (Real games had the bot take 0–2 Mana from Wells against the players' 24–28; a 10-round
  bot-vs-bot test went from 0 to 11.)
- Rules tests replay two real positions where the bot used to stall (tests/fixtures).

**Matches**
- "Leader vs Leader" splash when a match starts (stacked on phones). Click to skip.
- The victory screen says Defeat when you lose to the bot (no confetti), names Leaders
  instead of P1/P2, shows Mana from Wells, and has Rematch and Main menu buttons.
- Leader names replace P1/P2 in the turn header, winner banner and messages.
- End Turn reminds you when Mana would be wasted on a card you can play or a Unit can still
  attack. "Don't warn me again" turns it off.

**Setup and new players**
- Match Setup hides the seed, Reroll Seed, Sandbox, starting hand and Mana, A/B rule
  options, the server address and the developer drawers behind "Advanced options"
  (remembered; `?dev=1` shows them too).
- A short, current How to play replaces the old Quick start popup: shown once before your
  first match, and from the title screen and Match Setup.
- The deck draft offers only the two active Leaders of each faction.

## v0.162.1 — Faction title screen, Harvest Run backdrops

- The title screen now shows one faction per visit: its colour, its two active
  Leaders on either side, and three of its cards on the mode buttons. The
  faction emblems switch between factions; a picked faction stays on later
  visits, and otherwise the next faction comes round. Versus Bot, local play
  and Harvest Run start on the shown faction.
- Harvest Run: every screen now has the act's painting behind it (the corn
  fields in Act 1, the mills in Act 2, the storm in Act 3). Panels are glass,
  the map sits in a frame, the status bar has a Health bar, and buttons and
  cards are more polished.
- Harvest Run offers only the two active Leaders of each faction, as Match
  Setup does. Archived Leaders no longer appear as your Leader or as enemy
  Leaders.

## v0.162.0 — Harvest Run (roguelike mode)

- New title screen, which is also the loading screen. It offers four modes:
  Harvest Run, Play Online, Versus Bot and Deckbuilding, plus local 2-player.
  The Match Setup screen shows only the parts that fit the chosen mode and
  has a "Main menu" button. Closing My Decks or the Harvest Run returns to the
  title. Invite links (`?room=`) and rooms in progress skip the title. The
  title replaces the old "Quick start" popup.
- Faster first load: the 54 stylesheets are joined into one cached file,
  `assets/ui_skin/bundle.css`, made by `tools/build_css_bundle.py` from the
  list in `tools/css_bundle_sources.txt`. Run that script after editing any
  listed stylesheet. The data scripts now carry `?v=` too, so they are cached
  as immutable. A first visit now makes about 108 requests instead of 161.

A single-player run of short fights against the bot. Start it from the
**Harvest Run** button next to Start Match. Design: `docs/harvest_run_design.md`.
Code: `harvest-run.js`. 7 new rules tests.

- **Run setup.** Faction and Leader, difficulty (Easy, Normal, Hard), and sliders
  for board size (Small radius 3, Medium radius 4, Large radius 5), run length
  (1–3 acts), stops per act (4–6) and, once unlocked, Heat. The screen estimates
  the run's length and shows your records.
- **Starting draft.** 12 picks, 1 card of 3, from your Leader's own deck; the
  first 6 cost 3 or less. No Sagas or tokens, at most 2 copies.
- **Act map.** Rows of 2–3 linked stops (Fights, Elites, Events, Camps,
  Merchants), then a Camp and the act's Boss. Each fight shows its objective.
- **Fights against enemy forces.** The enemy has no Leader: a War Standard (0
  Attack, 0 Move) stands in its place, with Units already on the board and a
  small deck from another faction. Six objectives:
  - **Rout**: destroy the Standard, or leave no enemy Units (from turn 3).
  - **Hold the Heartland**: survive 6–8 turns while waves march on the centre;
    each enemy in the Heartland at the end of an enemy turn costs 1 of 6 Resolve.
  - **Seize**: hold the centre tile for 2 of your turns in a row.
  - **Hunt**: kill the fleeing Quarry before it escapes.
  - **Escort**: get your Caravan across the board.
  - **Breach**: destroy the Harvest Shrine and the Brood Nest.
- **Four act bosses**, each with a twist and a second phase: the Scarecrow King
  (Strawmen, then fire), the Drowned Bell (floods), the Ash Tyrant (fire and
  cinders) and the Harvest Mother (faction masks), who ends every run.
- **Leader Health carries** from fight to fight; the run ends when your Leader
  falls. After a boss you heal half your wounds.
- **Rewards and Kernels.** 1 card of 3 (or skip) after every win, plus Kernels.
  Elites and Bosses offer bigger cards (and an Enchant after an Elite); a Boss can
  offer your faction's Saga.
- **Enchants.** One per card, for the whole run: Lighter, Echo, Hardened, Honed,
  Swift, Kindred, Rooted, and a faction Enchant (Sandborn, Tideborn, Rootborn,
  Shieldbearer, Windborne, Bloodpact).
- **Leader Oaths** (instead of relics): pick 1 of 3 after each boss but the last.
- **The Merchant** sells cards (one from another faction), an Enchant and card
  removal for Kernels.
- **21 events**, several letting you take cards from other factions.
- **Camps**: rest, Enchant a card, or remove a card.
- **Heat 1–3**, unlocked by winning runs of 2+ acts.
- **Story slides with art.** A new run opens with a short illustrated story whose
  slides hint at what's ahead (objectives, Camps, the Merchant, the first boss and
  the Harvest Mother), ending in a one-screen How to play. Each new act opens with
  its own story and a slide on that act's boss with a hint for beating it.
- **Art.** 35 new paintings: the four bosses (on the board and in the Leader
  banner), the Caravan, Shrine, Nest, Strawman and Withered Husk, all 21 events,
  and the title, Camp, Merchant, victory and defeat scenes.
- Fix (deploy): `harvest-run.js` is on the server's allow-list of root files.
- **Smaller boards.** Player zones move in with the edge, the Mana Wells sit one
  hex in from the sides, the Heartland is the centre and its ring (7 tiles), and
  the camera zooms to fit.
- **Saving.** The run saves in the browser after every stop. A fight in progress
  restarts from its beginning after a reload.
- Fix: the attack forecast now counts the Hydra Tyrant's Tyrant bite when it
  survives a counter-attack.

## v0.161.0 — 26 more Duneborn cards

The Duneborn launched with 34 cards, about half of every other faction
(53–69), so their Leader decks used almost all of them and their curve was
the cheapest in the game. This adds 26 cards, bringing them to 60, mostly at
cost 4 and up. Code: `duneborn.js`. 7 new rules tests.

- **16 Units.** Salt Flats Nomad (1), Scarab Priest (2, Sand-Mend), Sandstalker
  (2, Burrow, Reburrow), Hydra Hunter (3), Dune Lancer (3, Lance), Sunpriest
  (3, Ranged 2, Sunstrike), Mirage Twins (3, Twin: brings a Heat Shade token),
  Sand Hydra (4, Heads 2, Burrow), Mirage Assassin (4, Mirage, Burrow),
  Wind-Carved Sentinel (4, Erode, Windworn), Quicksand Lurker (4, Quicksand),
  Caravan Master (4, draws per Sand next to it), Glass Golem (5, Glass Gaze),
  Tomb Keeper (5, Taunt, Deathsand), Hydra Tyrant (6, Heads 2, Tyrant) and
  Elder Sand Wyrm (7, Burrow, Erode, Upheaval).
- **8 Spells.** Wind Erosion (1), Heat Haze (2), Hydra Frenzy (3), Glassfire
  (3, Range 3 tile spell), Buried Cache (3, draw 2), Hydra Queen's Clutch (4,
  targets your Leader), Drought (4, dries Water and Flood) and Sunfall (5,
  destroys a Unit on Glass).
- **2 Artifacts.** Glass Buckler (+2 Health, Mirage) and Sun-Disc Standard
  (Watered, +1 Attack to allies next to it on Sand).
- **New keywords:** Sand-Mend, Reburrow, Hydra Hunter, Lance, Sunstrike, Twin,
  Windworn, Quicksand, Glass Gaze, Deathsand, Tyrant, Upheaval, Sun-Disc. All
  are in the ability matrix.
- **Leader decks rebuilt.** Sehkara: 33 unique cards, average cost 3.14 (was
  2.76), with the new Hydras, Frenzy and the Clutch. Yusef: 33 unique, average
  2.92 (was 2.70), with Glassfire, Sunfall, Sunpriest, Lancer and the Golem.
  Both still carry one Great Sandstorm and one The Desert Reclaims.
- Art prompts for the 26 cards and the Heat Shade: `docs/art_prompts_v0_161.md`.

## v0.160.0 — new faction: the Duneborn

The sixth faction: desert-folk of an endless sea of dunes, with two Leaders,
34 cards plus a Scarab token, two 50-card Leader decks, a 30-card starter deck
and a draft core. Code: `duneborn.js`.

- **Sand**, a new tile. It's a destroyed tile: it never burns, never floods
  and never becomes Forest or a Mountain again. Only the Duneborn make it, and
  nothing unmakes it. **Parched**: a Unit on Sand can't be healed unless it
  is Duneborn.
- **Leaders.** Sehkara, Mother of Hydras (3/13, Heads 1, **Brood**: a Hydra
  Hatchling hatches next to her each turn she starts on Sand, up to 2) and
  Yusef, Sand Seer (2/12, Ranged 2, **Sun-Glass**: each turn the Sand tile
  within 3 with the weakest enemy on it fuses into Glass).
- **New keywords.**
  - Erode: at the end of your turn, a tile next to the Unit turns to Sand. A
    Mountain cracks first and falls on the second Erode.
  - Burrow: hidden on Sand like Forestwalk. Its first attack from the Sand gets
    +1 Attack and surfaces it until its next turn.
  - Heads (X): attacks X times a turn. It grows a Head whenever it survives
    damage (up to 3; 2 for a Leader).
  - Sandbound: the price. Off Sand and outside your zone, the Unit has 1 less
    AP at the start of your turn.
  - Also: Mirage, Swarm, Clutch, Glassmaker, Watered.
  - Glass: a Unit on Glass takes 1 damage at the start of its turn and can't
    Burrow.
- **Cards.**
  - Draw: Desertify, Read the Dunes, Mirage Veil, Caravan Trader, Dune Scout.
  - Removal: Swallowing Sands, Entomb, Oasis Lost, Sun-Scorch, Sandstorm.
  - Artifacts: Scarab Amulet, Sunsteel Khopesh, Last Waterskin.
  - Sagas: Great Sandstorm, and the finisher The Desert Reclaims (needs 30% of
    the board to be Sand; it buries every enemy Unit on Sand and deals 6 to an
    enemy Leader on Sand).
- **Bots, forecast and docs.** The Planner bot values Sand for the Duneborn.
  The attack forecast counts Mirage and Burrow. Spell effects and colours, the
  victory taunts and the deck codes (`dune_`) all know the faction. There are 8
  new rules tests (92 in all), and the ability matrix and faction identities
  are updated. Art prompts are in `docs/art_prompts_v0_160.md`.

## v0.159.0

- **6-player free-for-all.** Pick "6 players" on Start Match (local) or in an
  online room. Every board edge now has a player zone: the 4-player layout plus
  one zone north and one south, with turn order going round the table (P1 → P6).
  - The board grows from radius 5 to radius 6 (127 tiles instead of 91, about 21
    per player, close to 4-player's 23), and the zones move out with the edge.
  - Six Mana Wells, one near each board corner, each shared by the two
    neighbouring seats (5 hexes from both of their Leaders' start tiles).
  - Leaders have double Health with six players (half again with four).
  - New seat colours: P5 orange, P6 teal. The six Leader cards stand three down
    each side of the board, and the board fits into the space above the hand so the
    south zone isn't hidden.
  - The server accepts rooms of 2, 3, 4 or 6, and its hidden-hand filter covers
    P5 and P6.
- Fix: starting a 2-player match straight after a bigger one could put the Leaders
  in the old table's start spots.

## v0.158.21

- **Planner bot fixes** (playtest: the Nereid bot held its Flood spells all game
  with 8 Mana spare; sims: bots ended turns with full hands and never finished a
  Leader).
  - Terrain now counts in the bot's score: Nereids value Water and Flood under and
    around their Units, Elphin value Forest, and fire on the ground is worth
    something when enemies stand in it. Flood spells used to look like lost Mana.
  - The search tried every Unit's moves before any card and ran out of time on a big
    board, so three-click Spells were never tried. Cards and abilities now go first,
    each choice gets a fair share of the time (at least 10 ms), duplicate cards are
    searched once, and the thinking time is longer (Normal 160 → 400 ms, Hard
    380 → 800 ms).
  - Urgency: after round 6, pushing toward and damaging the enemy Leader is worth
    more each round, so bot games stop stalling at a standoff. Units now earn credit
    for being close to the enemy Leader instead of a penalty for being far, so a
    fresh Unit in the back row is never worth less than keeping the card.
  - On a slow device each choice still gets at least 6 trials (a three-click Spell
    needs three), with a hard cap of three times the budget.
  - Sims (one game per pairing, every Leader twice): Leader kills went from 0 of 3
    games to 7 of 10, and no bot ended a game holding more than 7 cards (before: 20).

## v0.158.20

- **Graveyard and Deck window shows the card you click** (playtest: clicking a
  card sent you back to the board with nothing to read). The window now has a
  reading pane beside the list: full art, type and cost, stats, keywords (hover
  for the rule) and the whole rules text. The card also stays pinned in the side
  preview after the window closes.

## v0.158.19

- **Shield is about facing** (playtest: Humanum walls with Shield and stacked
  Armour took 1 damage from most Sylph hits). Shield now blocks 2 (was 1), and
  "in front" is the whole cone the Unit faces at any range, so it blocks
  Ranged attacks from in front too (before, only the 3 hexes touching its
  front). From the side or behind, only Armour counts.
- **Half gets through.** Shield and Armour together block at most half a hit:
  every attack and retaliation deals at least half its Attack, rounded up
  (was at least 1). Forecasts say "half gets through" when this applies.

## v0.158.18

- **Legion's March reworked** (playtest: it won Humanum vs Sylphs in one turn,
  taking Zephyra from 9 to 0 with trample damage, crush damage and a free +2
  attack). Now 6 Mana (was 7). The line forms and marches up to 3 hexes; enemy
  Units in its path are pushed back ahead of it, 1 hex per step, and take 1
  damage once (was 2 per push, or 4 if crushed). An enemy that can't be pushed
  stops the line. No automatic attacks: the line's Units keep their AP and
  attack as normal afterwards. The line still gains Armour (1) until your next
  turn.

## v0.158.17

- **Taunt only limits attacks.** A Unit in range of an enemy Taunt may only
  attack a Taunt Unit, but it can now move (including out of range) and use
  its abilities. Before, it couldn't move at all, which played like a Stun.
  Taunt and Taunted texts say so.
- The old "Export Match Log" box that stayed in the bottom-right corner after a
  match (even back in the room) is gone: logs upload automatically. The small
  ⤓ Log button in the side panel still downloads one by hand.
- Art for the seven v0.158.15 removal Spells (all 270 cards now have art).

## v0.158.16

- **Mana display.** Beside the Mana pips, a "Next" pill shows the Mana you will
  have next turn if you end now. Tap the pips for the breakdown: Mana now and
  maximum; this turn's refill, Mana Wells and Heartland; next turn's maximum,
  refill, unspent Mana carried over (and any that is over the maximum and
  lost), the Wells you hold, the Heartland, Strain, and the total. Checked
  against the real start-of-turn result over six turns.
- Clicking a Unit keeps the Tile panel open below the card preview, showing the
  ground it stands on (it used to close).

## v0.158.15

- **Removal Spells.** No Spell could destroy an enemy Unit, and every damage
  Spell could also hit the Leader, while 46 Units have 6+ Health. Seven new
  Spells target enemy Units only (so each deals 1 more than an any-target Spell
  of its cost), weighted by need and faction identity:
  - Humanum: Crossbow Volley (2: 3 damage, 4 if your Ranged Unit is within 2),
    Royal Execution (5: 3 damage, destroy if next to 2+ of your Units).
  - Daemons: Soul Rend (3: cast from a Unit; destroy it and the target),
    Hellbrand (3: 4 damage, set the tile aflame).
  - Nereids: Drag Under (4: 3 damage, destroy on Water or Flood).
  - Elphin: Deathbloom (4: 2 damage, destroy if Poisoned).
  - Sylphs: Skyfall (4: 4 damage, then blow it 1 tile).
  "Destroy" ignores Shield and Armour; Cloak and Submerge still hide a Unit.
  Deck swaps (all stay at 50): Darius and Seraphine +2 Crossbow Volley +2 Royal
  Execution; Karzul and Malgrith +2 Soul Rend +2 Hellbrand; Thalassa and Ondine
  +2 Drag Under; Nyxa +2 Deathbloom; Zephyra +2 Skyfall. Out: cheap filler
  bodies (Shield Bearer, War Engineer, Temple Acolyte, Field Chaplain, Ashborn
  Thrall, Brimstone Brute, Ember Whelp, Imp Trickster, Shellback Turtle,
  Sentinel, Leafshot Novice, Zephyr Sprite).
- Card preview: a keyword's rule only adds a chip for a keyword it grants
  ("Armour (1)"), not one it mentions, so Leaders no longer show Poison and
  Cloaked Units no longer show Purge, Silence or Nullify.

## v0.158.14

- **Submerge** (Nereids): the five Nereid Units printed with Cloak (Eel
  Assassin, Abyssal Assassin, Ink Shade, Wreck Siren, Moray Ambusher) have
  Submerge instead. It is Cloak only while the Unit stands on Water or Flood:
  can't be attacked or targeted, except while an enemy is next to it.
  Attacking surfaces it until its next turn; Silence, Purge and the rest work
  as on Cloak.

## v0.158.13

- **Haste** on seven fast attackers, mostly Humanum knights and the Daemon
  swarm: Destrier Lancer, Knight Errant, Squire of the Rose, Gibbering Imp,
  Lesser Fiend, Fire Dancer and Wind Scout. Their stats are unchanged: they
  attack the turn they are played, as every Unit could before v0.158.12.

## v0.158.12

Playtest fixes.

- **Units can't attack the turn they are played.** They can still move and
  spend AP. A new keyword, **Haste**, lets a Unit attack at once. An "Arriving" chip marks a Unit that came in this turn. The starting
  board is not affected.
- **Cloak** is lost while an enemy is next to it (within 1 tile), as the
  original design had it, and its rule text now says so. Attacking still
  breaks it until your next turn.
- **Card preview:**
  - Keywords the card's text names, or that another keyword's rule names (Chain
    on Arc Bolt, Armour in Perch), get a lighter chip, so every rule can be
    hovered. 71 of 311 cards were missing at least one.
  - Temporary effects (Perch or Phalanx Armour, Legion's March Armour, timed
    statuses, Arriving) are blue, dashed chips.
  - Attack, Health, AP and Range boxes turn green when buffed and red when
    debuffed, say "buff +N" or "debuff -N", and give the printed and current
    numbers on hover.
  - Spells show their Range (2 unless the card says otherwise).
- **Deck and Graveyard** open in a window you can browse at any time, either
  turn. The Graveyard has a tab for each player; clicking a card shows it in the
  preview.
- **Keep hand up**: End Turn and the action buttons move above the raised hand.
- **Online:**
  - When a match ends, the host can bring everyone back to the same room
    ("Back to room", on the victory screen and the Command Rail) and change the
    number of players or bots there before starting the next match.
  - The Server box is hidden on corngame.dev (there is only one server).

## v0.158.11

- Spell Ward now covers Poison from Spells. Poison a Spell puts on a Leader
  remembers where it came from, and each turn's tick on the Leader is halved,
  rounded up (3 becomes 2, 2 becomes 1). Poison from an attack, including a
  Leader's own Poison attack, still hits in full. Poison doesn't stack, so the
  Poison that's kept decides; on a tie the attack's Poison wins. Units are
  unaffected (they have no Spell Ward).

## v0.158.10

- Match logs upload automatically. When a match ends, the game sends its log to
  the collector (`tools/match-log-collector.gs`), which saves it as a JSON file in
  the Drive folder "Corn Game match logs" and adds a row to "Corn Game match
  stats". Online, only P1's browser sends it, so each match is stored once. Bot
  simulations and local copies (localhost) don't upload.

## v0.158.9

- Legion's March reworked (playtest: "weak for a finisher"). After picking the target you choose the direction: six arrows appear around it (Escape or a click off the board cancels). The group forms a line abreast through the target and marches up to 3 hexes that way, ignoring terrain. Enemy Units in its path are trampled: pushed on and dealt 2 damage, or 4 if they can't be pushed. Then each Unit in the line attacks an enemy in range at +2 Attack, and the line gains Armour (1) until your next turn. The bot still marches at the nearest enemy Leader.
- Phones: the game no longer shows a black screen. Held sideways, a phone gets the full board-first layout scaled to fit. Held upright, the setup screen works as before, and a match asks to be turned sideways ("Play anyway" keeps the stacked layout, which now scrolls). The developer notes at the bottom of the page are hidden. New file phone-fit.js.
- Off your turn online you can now: inspect Units on the board (click one), open the Command Rail, keep the hand up, toggle sound and fullscreen, read the Reference, and look at your Deck and Graveyard.
- The Deck button lists what is left in your deck, A to Z with counts, instead of the next 8 cards in draw order (it showed your upcoming draws). Deck and Graveyard show your own piles.
- New file playtest-v01589.js. Tests: Legion's March over and onto a Mountain, the chosen direction and the line, trample, +2 attacks and Armour until the next turn.

## v0.158.8

- Buffs from allies now show on the buffed Unit: a green rounded badge under its Artifacts ("+1", or "+2/+1" for Attack and Health), and a green "Buffs from allies" block in its card preview naming each source. Recorded sources: Warcry, buff spells (Testudo, Call of the Deep...), Leader bonuses on entering play (Imperial Guard, Tide Surge, Ambush, Pyre Legion, Skyhost, Treetop Watch), Aldreth's Forgemother and Seraphine's Grace. A Unit's own growth (Slayer, Soulfeed, Empower) isn't listed. New file ally-buffs.js.
- Close room works off-turn and before the match starts: the online turn guard was swallowing the button's click unless it was your turn.
- Tests: Warcry buffs every adjacent ally and records it; buff spells are recorded and drawn on the token.

## v0.158.7

Playtest fixes from two games against the bot (Darius v Ondine, Darius v Karzul).

- **Legion's March** is an unstoppable formation: the line now ignores terrain while it marches, crossing Mountains, Water, Flood and Forest, and it may halt on a Mountain. Only Units outside the line and the board edge stop it. (Before, any Mountain in the path stopped the whole march; in one playtest it moved 0 hexes.)
- **Finishers say why they can't be cast.** A finisher whose condition isn't met (Legion's March, the Burning Pact, the Old God, the World Tree, Heaven's Wrath) is dimmed in the hand, and its card and the message say what's missing, e.g. "needs 4 of your Units standing next to each other in one group (your biggest group has 3)". Before, the card looked playable and then offered 0 targets with no reason.
- **Draw spells have no target step.** Call to Arms and War Council resolve as soon as you click the Unit or Leader that casts them, instead of also asking for an allied target that did nothing.
- **Muster the Levy** says that the game places the two Militia on the first empty tiles around the target (you don't choose), and the log names the tiles.
- **Forest cover marker.** A Unit hidden by Forest cover shows a leaf on its token. Forest only hides Units with Forestwalk, so a Unit without the leaf can still be shot from range.
- 4 new rules tests (66 in all).

## v0.158.6

- Art for Second Wind (Sylphs), the one card that never had a painting: a spiral of wind lifting a fallen Sylph back into the sky. All 263 cards now have painted art.

## v0.158.5

- Thumbnail addresses now carry a version tag (`?v=`) taken from the thumbnails' contents (`art-manifest.js` `thumbTag`, written by `tools/build_art_manifest.py`). Cloudflare keeps images for 7 days, so it went on serving the old placeholder thumbnails after v0.158.4. Remade thumbnails now show straight away.

## v0.158.4

- 65 cards showed old drawn placeholder pictures or cropped old card frames in My Decks and other small views, even though their paintings existed. Their thumbnails are now made from the paintings, like every other card's.

## v0.158.3

- My Decks has a Card panel on the left. Point at a card, or press its "i" button, to see it in full in the panel: uncropped art, all of its text, what every rule on it means, and the Unit it summons. The panel scrolls, and has Add to deck and Add to sideboard buttons.
- The Card panel and the Deck panel on the right each have a Hide button. A hidden panel folds to a thin strip, so the card list gets the room, and the screen remembers which panels you hid.
- On phones, the "i" pop-up now scrolls and shows the whole card. Before, it cut the text off.

## v0.158.2

- My Decks card preview explains every rules word on the card, not just its keywords. Words such as Finisher, Forest, Recycle, Strain, Empower, Bloom, Foresight, Rally, Last Wish, Slayer, Heal, Mana Well and Summon now have definitions, and the keyword's number is filled in (Taunt (2), Recycle (1)).
- Words in the preview's rules text are underlined, and hovering one shows its rule. These hover tips used to sit behind the My Decks screen.
- Cards that summon a Unit (The World Tree Awakens, for example) show that Unit's stats, text and keywords in the preview.

## v0.158.1

- Art for the twelve cards that still had placeholders: Quartermaster, Shieldmaster, Tide Scryer, Seed Keeper, Bloomtender, Seedling Rite, Sap Harvest, Ash Oracle, Cinderbound Zealot, Wind Scout, Skyreading and Gale Shear. All 262 cards now have painted art. Midjourney jobs are recorded in `docs/midjourney/jobs.csv`.

## v0.158.0

- **My Decks card preview.** Rest the pointer on a card (computer) or tap its **i** button (any device) to see the whole card: large art, cost, stats, rules text, what each keyword does, and flavour. The preview has Add to deck / Add to sideboard buttons. Card names in the deck list open it too. Escape closes the preview first, then the screen.
- **Every faction card is now in My Decks.** The builder offered only cards that appear in some official deck, which left out Warhorse Barding, Chainmail Hauberk and Line Hoplite. It now offers every Unit, Spell and Artifact of the faction (summoned tokens such as Militia stay out).
- **Balance (Elphin):** Duskleaf Ranger 2/3 → 2/2, Leafshot Novice 1/2 → 1/1. Both bots agreed: on v0.157, Elphin won 72% of games with the Classic bot (120 games) and 88% with the Planner (30 games).
- Simulator: `CornSim.run({ slice: [from, to] })` plays part of the schedule, so several browsers can share one run.
- Docs: art prompts for the twelve cards that still have placeholder art (`docs/art_prompts_v0_157.md`), and a sideboard proposal for the ten official decks (`docs/sideboards_proposal_v0_158.md`, not yet applied).

## v0.157.1

- Online best of 3: the Sideboard / Keep buttons now work for the player whose turn it isn't (the online turn lock was swallowing their clicks).
- Online best of 3: starting the next game no longer sends a second, rejected update ("Expected baseRevision").

## v0.157.0

- **Best of 3.** Setup › Rules › Match length: Single game or Best of 3 (first to 2 wins). Works in hotseat, against the bot and online. The series score shows on the victory screen, and each game gets a fresh board. P1 starts every game.
- **Sideboards.** A deck in My Decks can have up to 10 sideboard cards (switch "Add to" to Sideboard). The 2-copy limit counts the main deck and sideboard together. Share codes carry the sideboard.
- Between games each human player chooses **Sideboard** (swap cards one for one, so the deck stays at 50) or **Keep the same deck**. Online, each player sideboards on their own screen; the host checks the decks with the deck rules and starts the next game once everyone is ready.
- Server: after a win in a best of 3, the host may start the series' next game even if it isn't their turn.

## v0.156.0

- Faction mechanics (approved). New cards, placeholder art:
  - Elphin, Bloom: **Seedling Rite** (Spell 1: at the start of your next turn, draw 2), **Bloomtender** (Unit 3, 2/4: next turn, if alive, draw 1). Both in Oakheart's deck.
  - Sylphs, Foresight: **Skyreading** (Spell 1: Foresight (3)) in Voltaris's deck. Wind Scout now uses Foresight (2) — a real pick — instead of bottoming the priciest card.
  - Costs: **Gale Shear** (Sylphs, Spell 2: 2 damage, 4 if you use up a Tailwind next to the target; Zephyra), **Sap Harvest** (Elphin, Spell 1: draw 1, 2 if you use up a Forest next to the target; Nyx'a), **Shieldmaster** (Humanum, Unit 3, 3/4 Taunt, Rally: an adjacent ally gives up its AP for Armour (2); Darius), **Cinderbound Zealot** (Daemons, Unit 2, 2/3: set its own tile aflame — it burns as normal — for +2 Attack; Karzul).
- Strain on Grand Paladin, Elder Ironbark, Ancient Kraken, Pit Fiend and Storm Titan: pay 2 less, start your next turn with 2 less Mana (on by itself when you can't pay full price).
- Empower (3) on Shield Bearer, Rootling Guard, Reef Scout, Gibbering Imp and Zephyr Sprite: pay 3 more, enter with +2/+2.
- Recycle (1) on every card costing 7 or more: pay 1, discard it, draw 1.
- Setup › Rules › Catch-up draw (off by default): start your turn with no cards, draw 1 extra.
- Choosing: select a card and an option bar appears over the hand (Empower, Strain, Rally, burn, use up Tailwind/Forest, Recycle). Foresight opens a pick screen. Options travel with the match state online; the Planner bot tries each option and Recycle.
- Rules tests: 61.

## v0.154.1

- My Decks, the Decks screen for players: open it from **My Decks** on Start Match (or `/#decks`). Your decks and the official Leader decks as tiles with the Leader, faction and a Legal / Not legal yet badge; New deck, Paste code, Copy and edit, Copy, Delete, Share code.
- Builder: Leader and deck name at the top (the Leader sets the faction), a card browser with cost chips, type, role (Draw, Removal, Taunt, Ranged, Flying, Healing, Terrain) and text search, and the deck list with the 50-card counter, Mana curve, Units / Spells / Artifacts, the draw count (with a nudge under 5) and legality as sentences.
- Fill for me completes a deck from the Leader's official list and the faction's cards, following that deck's Mana curve and keeping at least 5 draw cards. Test against the bot saves the deck and starts a match as P1 against the bot.
- On phones the builder's three panels are tabs: Leader, Cards, Deck.
- Decks are kept in this browser; share codes move them between devices.

## v0.154.0

- Draw package: five draw Units, one per faction, each drawing its faction's way. Quartermaster (Humanum, 3 Mana 2/3, Muster: draw with 3+ other Units), Seed Keeper (Elphin, 2 Mana 1/3, Forestwalk, draw by Forest), Tide Scryer (Nereids, 2 Mana 2/2, Absorb: draw on Water or Flood), Ash Oracle (Daemons, 2 Mana 2/1, draw when it dies), Wind Scout (Sylphs, 1 Mana 1/1 Flying, draw then put your most expensive card on the bottom). Placeholder art.
- Deck swaps: every playable 50-card deck now has 6–8 draw cards (was 1–6). Ondine +Tide Augury, +2 Siren Song, +2 Tide Scryer; Oakheart +Lifebloom, +Grove Cleanse, +2 Seed Keeper; Darius +Call to Arms, +2 Quartermaster; Seraphine +War Council, +2 Quartermaster; Karzul +Dark Tidings, +Dark Pact, +2 Ash Oracle; Thalassa, Nyx'a, Malgrith, Zephyra and Voltaris +2 of their faction's draw Unit.
- Deck rules: 50 cards, max 2 copies (Wildwood Surge 3), one faction. Problems read as sentences. A player-made deck can't start a match until it is legal; the builder won't add a third copy.
- Custom decks work online: the card list goes with your seat's picks and the host checks it.
- Share codes in the deck builder (tools page): Copy share code / Paste share code.
- Rules tests: 57 (six new for draw Units, deck legality and share codes).

## v0.153.0

- New Planner bot. Instead of a fixed priority list, it tries every legal move, attack, card play, spell target and Unit ability on a throw-away copy of the match using the real rules, scores the result and does the best. New cards and keywords work for it with no bot code. It plays with full knowledge: it reads the opponent's hand, and on Hard it plays out the opponent's reply, drawing their real next card.
- Setup screen: Bot difficulty (Classic, Easy, Normal, Hard) and Bot style (Tactician, Rusher, Warden), saved in your browser. Match logs record which bot played (`matchSetup.botBrain`).
- Unit abilities waiting for a target (Stoke, Call Tide, Absorb, Expend) are now obvious: a banner on the board names the Unit and ability with a Cancel button (Esc also cancels), legal tiles pulse while the rest of the board dims, and the acting Unit glows.
- Equipped Artifacts now show as gold badges down the right edge of a Unit, like statuses on the left; hover for the Artifact's text.

## v0.152.13

- Ondine's Undertow: the first time each turn her spell Pushes or Pulls an enemy, the tile it lands on becomes Flood (if it is already Water or Flood, nothing changes and the use is kept for later that turn). Undertow still deals 1 damage on every Push or Pull.

## v0.152.12

- Molten Crown: a Unit Karzul's Crown places on a Flame tile is Emerging (shown as a status): it can move that turn but cannot attack until its owner's next turn.
- Nereids: every Nereid Unit has Waterwalk (41 Units; card text shows it). Thalassa's Tide Surge now reaches all of them.

## v0.152.11

Balance pass from a Voltaris vs Karzul playtest:
- Spell Ward (new keyword on every Leader): Leaders take half damage from Spells, rounded up (5 -> 3, 3 -> 2, 1 -> 1). Static, combat and other Unit damage are unchanged.
- Raise the Crag: Range 3 -> 1 (still 1 Mana, still draws a card).
- Karzul gains Stoke: once per turn, spend 1 AP to set an empty tile next to him aflame (the Card Ability / Expend button).
- Kindle: if the Unit's tile is already aflame (Karzul's Molten Crown lights it first), it sets the empty tile next to it nearest an enemy Leader aflame instead.
- Starfall Archer 4/4 -> 5/5. Siege Ballista 4/3 -> 4/4.
- Map generation: near the Heartland (within 3 of the centre), a Mountain or Water tile touching another one is turned to Plains 65% of the time, so walls that force a long detour are rarer; lone tiles are untouched. Over 300 seeds, clustered tiles near the centre fell from 8.5 to 1.9 a map.
- The Playtest Bot does not use Stoke and does not account for Spell Ward.

## v0.152.10

- Fix: the server's file allow-list was missing `rail-trim.js` and `tools.html`, so v0.152.9's trimmed rail and tools page did not load on the live site.

## v0.152.9

- Tools page: the card library, deck builder, card creator, ability matrix, analytics, rules inspector, terrain tools and full log moved off the game page to `tools.html` (opens `/?tools`, everything as before, Developer Tools open). On the game page that block was a third of the page and was updated on every click.
- Game rail: one Tile Gallery and one Tile Inspector button (were three and two); the test buttons Draw Card, +1 Test Mana and Reset Current Match are tools-page only. The bot recovery panel stays, in a section now called Bot Recovery. Quick start no longer points at Developer Tools.
- Fix: a retired, hidden map-filter panel was copied into the rail on every redraw, so the page grew all match long. It now keeps one copy.

## v0.152.8

- Loading: the hidden default match is no longer drawn before the setup screen. The page used to build a board and hand behind the loading screen and fetch hand card art (17 images, about 790 KB) that nobody could see; the match is now drawn once, when the setup screen closes.

## v0.152.7

- **Less to download (Render bandwidth)**:
  - The setup screen only loads art for Leaders on screen: archived Leaders are skipped and hidden Player 3/4 panels load nothing until shown (2-player setup: 10 Leader images instead of 23).
  - The server stamps every script and stylesheet with its own content hash as it sends the page, so a deploy only makes players re-download the files that changed.
  - Files with that stamp are kept by the browser for a year; pictures for 7 days (was 1); both still check for changes with a tiny request after that.

## v0.152.6

- **Smaller card art downloads**: card and Leader art is now sent at 480×720 instead of 640×960 (all art: 24.9 MB → 16.1 MB, about 35% less per new player). The biggest the game ever draws a painting is about 235 px wide, so it stays sharp on high-density screens. `tools/make_webp.py --force` rebuilds it.

## v0.152.5

- **Oakheart's deck can grow the World Tree's Forest**: Twinned Arrows ×2 and Moonshot ×2 are out; Wildwood Surge ×3 (2 Mana: a tile and each tile next to it become Forest) and a second Seedcaller Druid are in. Still 50 cards. Elphin cards left out of both decks: Twinned Arrows, Moonshot.

## v0.152.4

- **Oakheart: 2 AP (was 1)**, so he can reach Forests for Rootcall, the Heartland and Mana Wells.

## v0.152.3

- **Oakheart gains Rootcall**: your Units may be played on an empty Forest tile next to him.
- **Leader portraits never cover the board (3-4 players), on any screen size.** The game tries two layouts and keeps the one with bigger tiles: tall portrait columns beside the board (wide screens) or short portrait cards in strips above and below it (narrower screens). The bottom-right portrait also keeps clear of the End Turn and Mulligan buttons.

## v0.152.2

- **Holyfire is player-targeted.** When a Holyfire Unit is healed on your turn, the enemies within 2 get gold rings and a bar asks you to click one (or Skip). You can't end the turn while a Holyfire is waiting. With only one enemy in reach it fires straight away. A bot's Unit, or one healed on someone else's turn, still burns the weakest enemy so the game never waits on a click that can't come.

## v0.152.1

- **Nyx'a stays** as Elphin's second Leader (ten playable Leaders). Elphin's 50-card decks were redrafted between Oakheart and Nyx'a from Faelan's and Sylvae's cards; no Elphin unique cards are left over now.
- **The turn player's effects resolve first**: at the start of your turn, your own effects (Benediction and other heals, Flameborn, Eyrie, auras) happen before Poison and Flame damage your Units. Poison and Flame are then dealt in order.

## v0.152.0

- **Roster cut to nine Leaders** for playtesting: Darius, Seraphine, Oakheart, Thalassa, Ondine, Malgrith, Karzul, Zephyra, Voltaris. The other eleven are archived: still in the game data with their decks (old logs and tests load), but hidden from setup.
- **50-card Leader decks**: each keeps its 30 cards and adds 10 cards × 2 drafted from its faction's archived Leaders (7 Units, 3 Spells or Artifacts). Voltaris also gets Gale Dancers to make Tailwinds.
- Unique cards of archived Leaders not in any deck: Humanum 12 of 32, Elphin 25 of 35 (0 after v0.152.1), Nereids 5 of 25, Daemons 3 of 23, Sylphs 2 of 18.
- **Ondine gains Tidegate**: your Units may be played on any empty Flood tile, draining it.
- **Voltaris gains Stormgate**: your Units may be played on one of your Tailwinds next to him; the Tailwind is used up.
- **Draw per turn** setup rule (1 or 2) for A/B testing; it is saved with the match and works online.

## v0.151.0

From the 19 December 4-player playtest.

**Board and screen**
- Leader portraits sit on the side of the board where their own zone is, in a narrow upright layout, with a gutter so no tiles are covered (4-player tiles 91 px, 3-player 98 px).
- The raised hand now goes above the portraits: any portrait under the hand hides until it drops.
- Full-screen button (⤢) beside ⤓ Log, or press F.
- A louder chime and a gold flash round the screen when your turn starts; a steady gold edge while it is your turn.
- The "Player N to play" pop-up no longer gets stuck when the tab was in the background.
- Sounds and spell effects kept stopping late in a match: they watched the log's length, which stops growing once the log is full. They now find the new lines by content.
- End screen: a standings table with every player's place, damage, damage to Leaders, kills, Units lost, cards, Mana, healing, and when they were knocked out.

**Rules**
- Starting zones grow by one ring on round 6 and again on round 11 (shown with dashed outlines).
- Taunted is shown as a debuff. Cleanse and Purge remove every debuff, Taunted included, for the rest of the turn.
- Skirmish: a Ranged Unit (not a Leader) that starts a step next to an enemy steps away for 0 AP, once a turn.
- Poison from a Unit's attack lasts 3 turns; a Leader's Poison (Nyx'a) never wears off.
- Flame deals 1 damage (was 2).
- Slayer: Heal also heals 1 on every damaging hit; Slayer: Attack also gives +1 Health per kill.
- Legion's March: any 4 of your Units in one connected group.
- A Daemon Leader counts as an Elder Demon for The Burning Pact.

**Cards and Leaders**
- Blood for Fire: 0 Mana (was 1), and draws a card.
- Malgrith's Pyre Rite: 1 damage (was 2), and the tile catches fire.
- Seraphine: no longer Ranged (range 1). Grace: any healing on your Units gives Shield; healing past full Health gives +1 Attack and +1 Health, once a turn per Unit. Eclipse (10 Mana, once a match): her healing Spells can target enemies for double damage.
- Templar of the Dawn and Paladin gain Holyfire: when healed, they deal that much damage to the weakest enemy within 2.

## v0.150.6

- Tailwind tiles are drawn as a tile effect: blowing wind streaks, a dashed edge in the owner's colour, and a "≋ 0 AP" badge with pips for the turns left. The tile panel explains what it does.
- Leaders stand out on the board: a gold crown above the token, a gold outer ring and a slow glowing halo in the seat colour.
- 3- and 4-player: the board turns 60° so P2's zone is top-centre. The view fits the tiles to the space left of the Command Rail, so the board is as big as it can be (tiles about 89 px, up from 61–73). Each Leader's portrait takes its own corner, in a more compact size.
- 3- and 4-player: Leaders get a third more Health in 3-player (11→15, 12→16, 13→17) and half again in 4-player (11→17, 12→18, 13→20).
- Legion's March: Armour Units now count alongside Shield and Taunt, and the line needs 4 Units, not 5.
- Seraphine's Benediction heals her two most damaged Units within 2 of her, and each Unit she heals gains Shield, which also lets it join Legion's March.
- Every script tag in index.html now carries the current version, so browsers stop running cached copies of files changed in earlier releases.

## v0.150.5

- Staying up to date: a screen opened from an old copy of the site reloads itself. The server now refuses to create or newly join a room from any other version, and the screen reloads to the latest one. Players already seated can always reconnect, so a game in progress survives a deploy.
- End game & close room: a button at the bottom of the Command Rail's Turn Actions (online only). After a confirm, it ends the game and closes the room for every player; the room can't be rejoined or restored.

## v0.150.4

- The new-version banner now also shows during a game (checked every minute): "Finish this game, then everyone reload before the next one." Before, a game that reconnected after a deploy kept running the old rules with no warning.

## v0.150.3

- Mana starts at 3 on your first turn. Your maximum still grows by 1 each turn, up to 8, but you no longer refill to full: you refill 1 on your 2nd turn, 2 on your 3rd, and so on (full again from about turn 9). Unspent Mana carries over, up to your maximum. Mana Wells and the Heartland add on top, up to 11 a turn, so they matter most in the early and middle game.

## v0.150.2

- Mulligan as often as you like in round 1, before you play a card. The first is free. Each one after it draws one card fewer.
- New "▲ Keep hand up" button on the hand's title bar keeps the hand raised. Off by default, so the hand still drops down as before. Your choice is remembered.
- Water tiles now say "−1 AP" instead of "+1 AP", which read like a bonus. Entering Water still costs 1 extra AP (Waterwalk ignores it).
- The board overlay (danger shading and unit ranges) is now off by default. Turn it on from Overlay on the hand bar, or press T. A mode you already picked is kept.
- Fix: Poison from Spells (Envenom, Thorn Volley, Deep Sting, Plague Bloom) dealt 0 damage. It now deals 1 damage at the start of each of the target's owner's turns, for 2 turns, as Paralytic Sting already did. Poison's rule and card texts now state its damage and how long it lasts: from a Spell, the turns shown; from a Unit's attack, until Cleansed or Purged.
- Push and pull preview: while choosing a Spell's target, hovering a target shows a dashed arrow to where each Unit will end up, before you commit. A Unit with nowhere to go shows "blocked" and the blow damage it takes, and one that would die is marked. Works for every forced-move Spell (Push, Pull, Gust, Breaker Wave, Whirlpool, and the rest).
- Poison doesn't stack, and a new Poison no longer weakens an old one. A second Poison keeps the higher damage and the longer duration of the two. Before, Envenom on a Unit with permanent Poison (2) swapped it for a 2-turn Poison (1).
- Online, the End Turn buttons disappear while it's another player's turn, instead of showing a greyed-out "End P2 Turn".
- End Turn buttons read simply "End Turn", without the player number.
- Sylph wind reworked, so it no longer overlaps the Nereid tide. Gust and gust Spells now blow in a straight line and never slide around things. An enemy that hits a Unit, a Mountain or the board edge is slammed and takes 1 damage, and an enemy Unit it hits takes 1 too. Your own Units are never hurt. (Nereids keep flowing pushes and pulls.)
- Tailwind tiles: Gust of Wind leaves a Tailwind on each tile it blows the enemy off. Each of your Units can move onto a Tailwind once a turn for 0 AP. It lasts until the end of your next turn.
- Zephyra now has Gust (1) herself, and Galeforce also makes every one of her side's Gusts leave Tailwinds (blows still deal 2).
- The push preview shows slams on both Units, and the Tailwind tiles a Spell would leave.
- Forward summoning: one Leader and one card in each faction can bring Units in away from the Player Zone.
  - Humanum: Darius's Muster plays a Unit next to him while he has all his AP, using it all up. Card: War Engineer's Encampment.
  - Nereids: Ketos's Tidegate plays Units onto any empty Flood tile, draining it. Card: Pearl Diver gains Surfacing (any Water or Flood tile within 2 of your Units).
  - Elphin: Sylvae's Moonpath lets one Unit a turn step from a Forest to any other empty Forest. Card: Mistwalker gains Rootgate (any Forest tile within 2 of your Units).
  - Sylphs: Aeris's Skydrop plays Flying Units next to her. New card: Second Wind (4 Mana) returns your best Unit costing 4 or less from the graveyard next to an ally; it replaces Windshear in Aeris's deck.
  - Daemons: unchanged (Karzul's Molten Crown, Hellgate Units).
- Flying added to Voltaris, Windcaller Adept, Gale Dancer and Wind Runner, so Sylphs aren't walled in by their own Mountains. Cyclone Elemental, Spark Sentry, Windwall Guardian and Storm Acolyte stay grounded.
- Base Mana now stops at 8 instead of 10. Mana Wells and the Heartland add on top, up to 11 a turn (room for future 11-cost cards), so holding the middle is how you reach your biggest turns, but you aren't forced to.
- Version check: a screen running an older version than the server shows a banner with a Reload button, and can't create or join a room until it reloads. Everyone in a room now plays the same build.

## v0.150.1

- Mana Wells in 3- and 4-player games now sit outside the Heartland, so holding them spreads players out instead of piling everyone into the middle. 3 players: each well is 6 hexes from the two players who share it (was 7, and inside the Heartland). 4 players: the two wells that were inside the Heartland move out one hex, so every player has one well 5 hexes away and one 6 away.

## v0.150.0

- A real victory screen. The winning Leader rises in the middle in a burst of light in their faction's colour, with confetti and a choir. They trash-talk every player they beat, by name, in their faction's voice. A few of the match's numbers sit underneath, with ⤓ Log and "Back to the board".

## v0.149.9

- A lobby no longer gets stuck when the server restarts (every deploy) before the match starts. Each player's screen reopens the lobby under the same room code and takes back its own seat, keeping the picks already made.

## v0.149.8

- Spells look and sound like their faction. Humanum attacks fly as arrows (a volley for area spells), and their healing and blessings glow gold with a holy chant. Nereid spells splash, Daemon spells burn, Sylph spells crack with lightning or blow a gust, and Elphin spells shoot arrows, grow roots, bubble with poison or scatter leaves. With motion off, only the sounds play.
- Finished matches can be recorded automatically for balance stats, sent to a Google Drive collector (tools/match-log-collector.gs). It stays off until the collector's address is set. Match Setup says that matches are recorded.

## v0.149.7

- New keyword, Saga: a Saga Spell can only be cast by your Leader. Nine Spells are Saga: the five Finishers (The Burning Pact, The World Tree Awakens, Legion's March, Call of the Old God, Heaven's Wrath) and the 6-Mana area Spells (Conflagration, Wrath of the Wildwood, Judgement of Dawn, Storm Front). A cheap Unit no longer calls down a faction's biggest magic, and the caster has to be where the Leader is.

## v0.149.6

- Online, off-turn: a card you click in your hand stays in both previews. The other player's selections and moves no longer pull your preview away, and the right preview no longer blanks to "Opponent card preview hidden" while you are reading your own card.
- Spells now show what they inflict (Nullify, Stun, Root...) as chips in the left preview, so they can be hovered for the rule.
- Keyword help fills in X: Static (1) reads "deal 1 damage", in both previews and the hover tips. Keywords whose rule uses X always show their number.
- A large Round counter in the turn box.
- Mana Wells are drawn as their own tile: a glowing violet well with a gem, its rim in the colour of the player holding it (pulsing gold when nobody does).

## v0.149.5

- A "⤓ Log" button in the turn box (top left) exports the match log at any time, including after the match ends. The old Export Match Log button sat in Developer Tools, which this layout hides, so missing the end-of-match pop-up meant no log.

## v0.149.4

- Online matches survive a server restart. Rooms only lived in the server's memory, so a deploy mid-match wiped them; both screens then quietly dropped to local play and each player carried on alone (the desync in the Karzul vs Ketos game). Now the first player back rebuilds the room from their last confirmed copy, the other fills in their own hand and deck, and play waits until both are back.
- If a room really can't be recovered, the screen says so with a pop-up instead of a small notice.

## v0.149.3 (2026-12-18)

- Clicking a card in your hand now keeps it in both card previews until you click something else, even when you can't afford it (the preview says why it can't be played). Before, a card you couldn't afford only showed while hovered, so moving the mouse to scroll a long card (like Call of the Old God) jumped the preview back to the last Unit. Clicking or scrolling inside a preview keeps the card.
- Online matches have a Resync button again, in the turn box at the top left. The old one sat in an Online Room panel this layout hides. It works on the other player's turn too, as do the card links in the Action Feed (the off-turn lock was blocking both).

## v0.149.2 (2026-12-18)

- Card and Leader names in the Action Feed are now gold links. Click one to show that card in both card previews (left and right), so you don't have to remember what it does. Clicking anywhere else goes back to the normal preview.

## v0.149.1 (2026-12-18)

- Debuffs are much clearer on the card previews. The right-hand Card Preview showed none at all; it now has a red Debuffs box listing each one with its icon, damage or turns left, and what it does. The left card preview shows the same box instead of plain keyword-style chips. Covers Poison, Stun, Root, Silence, Nullify, Revealed (Cloak suppressed), Asleep (Slumber), and standing in an enemy's fire (Burning).
- Match Setup has a Heartland tickbox (on by default). Untick it to play a match without Leader's Presence: no +1 Mana, no gold outline, and the bot doesn't walk its Leader to the middle. Stored in the match state so online seats agree.

## v0.149.0 (2026-12-18)

Hellfire: new ways for Daemons to bring Units into play (hellfire.js). The bot is not taught them.

- New keyword **Sacrifice**: as you play this, you may destroy one of your Units (not your Leader). It costs that Unit's Mana cost less and enters on its tile. Units that did not come from a hand (Broodmother and Imp Swarm Imps, tokens) give no discount. The sacrificed Unit's Last Wish still happens.
- New keyword **Hellgate**: may be played on any empty tile whose neighbours are all aflame. Water and Mountain neighbours are ignored, but at least 3 must be burning.
- **Karzul's Molten Crown** reworked: your Units can be played on any empty Flame tile. That puts out 1 Flame tile for a 1-3 Mana Unit, 2 for 4-6, 3 for 7+ (the tile it enters first, then the nearest). Flameborn Units relight the tile they land on and keep +1 Attack on Flame.
- The six Elder Demons each have their own trick now:
  - Elder of Cinders (5, 5/6): Kindle, Flameborn (was Flameborn, Ignite).
  - Elder of Ash (5, 4/7): unchanged, Flameborn, Last Wish: Inferno.
  - Elder of Embers (5, 4/6): unchanged, Ignite, Move 3.
  - Elder of the Pyre (8, 8/8): Sacrifice (was 6 Mana 6/6, Ignite, Last Wish: Blast 2).
  - Elder of Brimstone (6, 5/7): Hellgate, Flameborn (was Flameborn, Ignite, Last Wish: Ignite).
  - Elder of the Abyss (7, 7/8): Soulfeed, Ignite (was Flameborn, Ignite, Last Wish: Inferno).

## v0.148.5 (2026-12-18)

Faster start, no flash of the old layout.

- About 40 old add-on patches each redrew the whole screen while the page loaded (~1.5 s of the 1.8 s spent in game.js). They now wait, and one redraw happens when every script has loaded (boot-done.js). game.js start-up: 1.8 s -> 0.24 s; page ready at ~1 s instead of ~3.5 s.
- A short "Loading The Corn Game..." screen shows until then, instead of the bare starting layout. If a script ever fails, the loading screen still clears after at most 8 seconds.

## v0.148.4 (2026-12-18)

Much less bandwidth per player.

- Every picture under assets/ now has a WebP copy (897 MB of PNG -> 39 MB). Card paintings are 640 px wide. The server sends the WebP whenever a browser asks for the PNG and accepts WebP, so no game code changed; the PNGs stay as the originals.
- Caching: every file gets a content-hash ETag, so a browser checking "has this changed?" gets a tiny 304 instead of the file. Pictures are kept for a day before checking (was 5 minutes with no ETag, which meant full re-downloads).
- tools/make_webp.py (Pillow, in tools/.venv) makes the WebP copies; tools/build_art_manifest.py runs it after new art.

## v0.148.3 (2026-12-18)

- Painted art for the 16 new cards: the five finishers, six Elder Demons, the Old God, the World Tree and the three Nereid tide cards.
- Fix: cards added since v0.143 showed their drawn placeholder even once painted (art-manifest only read two prompt files). It now reads every art prompt file, so War Council, Crushing Tide, Lifebloom, Dark Tidings, Tide Augury and Read the Winds show their paintings too.

## v0.148.2 (2026-12-18)

- Fire and Flood push each other back: setting a Flood tile aflame boils the Flood away and the fire takes the tile. Real Water still never burns, and flooding a burning tile still puts the fire out. The Burning Pact can now burn through a Nereid flood.

## v0.148.1 (2026-12-18)

Three Nereid tide cards, one copy in each Nereid Leader deck, so the sea can reach the Old God's 50% (bots now reach it in about 4 Nereid games in 10).

- Rising Tide (4 Mana Spell, Range 3): Flood target tile and every tile within 2 of it.
- The Sea Remembers (5 Mana Spell): Flood the 8 tiles next to Water or Flood nearest target ally.
- Deluge Priestess (3 Mana, 1/3 Unit): Waterwalk. Wellspring. Tideflow: at the start of your turn, Flood a tile next to her.

## v0.148.0 (2026-12-18)

Finishers: one alternative win card per faction, in all four of its Leader decks (1 copy each).

- Daemons, The Burning Pact (6 Mana): needs 3+ of your Elder Demons on the board; target one. Every tile inside the shape your Elders mark out is set aflame for 3 rounds. Six new Elder Demons (5 to 7 Mana, high Attack, Flameborn, Ignite, Last Wish), one of each in every Daemon Leader deck.
- Nereids, Call of the Old God (10 Mana): needs 50% of the board under Water or Flood. Summons the Old God: 20 Attack, 20 Health, Move 3, Range 2, Titanic, Slumber (1), Abyssal Reach (attacks any enemy on Water or Flood, at any range).
- Elphin, The World Tree Awakens (10 Mana): needs 30% of the board to be Forest. Summons the World Tree: 0/30, Titanic, Taunt (2), Rootspread (each turn Forest spreads 1 hex further from it and enemies outside Forest gain Poison 2).
- Humanum, Legion's March (7 Mana): needs 5+ Shield or Taunt Units in one connected line. The line marches up to 3 hexes toward the nearest enemy Leader as one, then each Unit attacks.
- Sylphs, Heaven's Wrath (8 Mana): needs 8+ Spells in your graveyard. Deals that much damage to an enemy, then Chains to the nearest enemy within 2 for half, and so on.
- New keywords: Slumber (can't act until it wakes), Titanic (can't be Stunned or Rooted), Elder, Abyssal Reach, Rootspread. A finisher that can't be cast yet says why.
- Combat forecast: Slayer: Heal now counts against a Last Wish blast.
- Art prompts for the 13 new cards: docs/art_prompts_v0_148.md.

## v0.147.4 (2026-12-18)

- Clicking a Unit's portrait now works for attacks and ability targets, not just the sliver of tile around it. With one of your Units selected, clicking a highlighted enemy's portrait attacks it (before, it only inspected the enemy). The same goes for Absorb and Leader or Unit ability targets.

## v0.147.3 (2026-12-18)

- Sylphs: 18 of the 29 Sylph Units lose 1 Health (Gale Dancer 2), from 1.70 to 1.36 Health per Mana, in line with the other factions. Flying and Move are their strength; being fragile is their weakness.
- Zephyr Mending now targets only an allied Unit on a Mountain (Heal 3, +1 AP).
- New design doc: docs/faction_identities.md (each faction's play, theme, strengths, weaknesses, keywords; card design rules).

## v0.147.2 (2026-12-18)

- Painted art for War Council, Crushing Tide, Lifebloom, Dark Tidings, Tide Augury and Read the Winds (they had placeholders).

## v0.147.1 (2026-12-18)

- A deck for every Leader: 20 new 30-card decks, built from the Leader's own archetype (2 copies each), then core cards and the faction's best other cards, with a full Mana curve, at least 8 Spells and some card draw.
- The deck dropdown lists the Leader decks first; choosing a Leader switches to that Leader's deck (unless you picked a draft, an upload or an older deck). The older starter and test decks stay at the bottom.
- New core draw Spells, each in its faction's style, where a condition only ever adds: Dark Tidings (Daemons, 1 Mana): deal 1 damage to your own Unit or Leader, draw 2. Tide Augury (Nereids, 2 Mana): draw 2; Absorb: if the target ally stands on Water or Flood, draw 1 more (Flood is used up). Read the Winds (Sylphs, 2 Mana): draw 2, and 1 more if the target ally has Flying. These factions had no card draw outside one archetype.

## v0.146.4 (2026-12-18): less lag, especially in 4-player matches

- A board redraw took ~300-430 ms in a 4-player match. The tile inspector
  and threat panel recomputed every enemy Unit's movement range for each tile,
  several times per redraw (~8,000 path searches). Those results are now kept
  until the game changes: a redraw takes ~85 ms. Bot turns run about twice
  as fast too. Seeded bot games play out identically with and without it.
- Choosing "Draft a deck" locks that seat's Leader dropdown and portraits:
  the draft picks the Leader.
- Click any empty tile on any turn (yours, a bot's or another player's) to inspect it in the tile panel, bottom left.
- Heartland: radius cut from 3 to 2; a glowing gold border and soft tint mark the area, and the tile panel says when a tile is in it.
- Mulligan and Cancel now sit by the End Turn button on the board (they were in a hidden side panel).
- Mulligan: a full-width button directly above End Turn, only in round 1, once per player.
- Fixed a crash when leaving an online room mid-match.
- Online: a burst of updates (each step of a bot's turn in a 4-player room)
  now redraws once per screen frame instead of once per update, and your own
  move is no longer redrawn a second time when the server confirms it.

## v0.145.3 (2026-12-17): online lobby, Resync and off-turn card preview

- Online lobby: a banner says which seat you are (in your seat's colour) and
  what happens next; your column is outlined and every column is labelled.
- Every online player picks their own Faction, Leader and deck. Picks are
  sent to the server (new SEAT_CHOICE message) and filled in on the host's
  screen; the host can no longer change another player's picks.
- Drafting works online: each player drafts on their own screen, and the host
  can't start until everyone has finished. Fixed the host's own draft never
  starting the online match.
- Resync: the Reconnect button now shows all match long, labelled Resync while
  connected. It rejoins the room and reloads the server's copy of the match.
- Skipping a disconnected player's turn (3-4 player rooms) now waits 90
  seconds instead of 20-25, so a locked phone screen doesn't cost a turn.
- Card preview: hovering your own cards on the other player's turn (online or
  against the bot) shows them in the Card Preview again.

## v0.144.0 (2026-12-17): Leader's Presence

- New rule: at the start of your turn, gain +1 Mana if your Leader stands in
  the Heartland, the gold-edged tiles within 3 hexes of the board's middle.
  This gives Leaders a reason to come forward and speeds games up.
- The Playtest Bot now walks a healthy, safe Leader towards the Heartland.
- Fixed log and help text that still named the old Mana Well tiles.

## v0.143.0 (2026-12-17): playtest fixes, X Spells, Cancel and Mulligan

From the first round of live player feedback.

Rules
- Spell range is now a flat 2 hexes from the caster, or the range the card
  states. The caster's attack range no longer counts (it made Ranged Units
  too strong). Conduit (X) still adds X on top, printed ranges included.
- Forestwalk: an enemy next to a Unit hidden in a Forest can now target it
  with Spells, not only attack it.
- Mana Wells moved out from (-2,0)/(2,0) to the flanks at (-4,0)/(4,0). They
  are still 6 hexes from each deploy zone.
- Mulligan: before you spend Mana or end your first turn, you can shuffle your
  hand into your deck once and draw the same number.

Cards
- More draw: Holy Light, Mist Veil, Siren Song, Grove Cleanse, Moonlit Veil and
  Updraft now also say "Draw 1."
- New X Spells (spend all your Mana; X is what you spent): War Council
  (Humanum, draw X - 1), Crushing Tide (Nereids, deal X damage), Lifebloom
  (Elphin, draw 1 then heal X). Each replaces one copy of a similar card in
  its starter deck and joins the draft pool.

Interface
- Cancel button (and Esc) backs out of a selected card or Spell without
  spending anything.
- Debuffs on the board: larger icons with a red rim, a dashed red ring round
  the Unit, a turns-left or damage number, and plain-language tooltips.
- Card previews list the Units a card creates (Cinder Imp on Vex, Brood Warden,
  Imp Swarm and other Broodborn cards).
- The draft shows what each keyword on a card does.

## v0.142.0 (2026-12-16): Sylphs get Conduit; ready for live testing

- Sylphs (storm casters): Tempest Mage gains Conduit (1), so its Spells reach
  4 hexes. A second change, Windcaller Adept 1/4 -> 2/4, was tried and left
  out: it pushed Sylphs from 40% to 59% in bot games. It is the next lever if
  live testing shows Sylphs are weak.

200 bot games: Daemons 55%, Elphin 50%, Humanum 49%, Nereids 41%, Sylphs 39%.
A run of 40 games per faction swings about 8 points either way, so this
release goes to live player testing before further balance changes.
Rules tests 51/51.

## v0.141.0 (2026-12-16): Faction balance, Conduit, and a bot that respects fire

Daemons won 72.5% of bot games; the other factions ranged from 26% to 48%.

- Bot fix: the Playtest Bot now treats enemy flames as dangerous ground and
  steps its Units and Leader out of fire. Before, a burning Leader stood still
  and took 2 damage a turn until it died, which made Daemons look stronger in
  bot games than they are against a person.
- Daemons: Pyre Zealot costs 3 (was 2). It was their strongest card by far.
- New keyword, Conduit (X): Spells cast from this Unit reach X hexes further
  (the old design sheet's "Magical Conduit"). On Undertow Adept (Nereids) and
  Starbloom Mystic (Elphin).
- Nereids (tide and control): Tidecaller gains Tidebound. Riptide Lure is
  now Range 3, Pull (2), then 1 damage (was Pull (1), Range 2, no damage).
- Elphin (the forest heals its own): Canopy Runner and Briar Warden gain
  Verdant (1); Grove Healer gains Mend (1). Faelan, the only Leader with no
  ability, gains Treetop Watch: your Units with Ranged enter play with +1 Health.
- Humanum (formation): Royal Commander 3/5 (was 3/4); Divine Blessing costs 5
  (was 6).

200 bot games: Daemons 56%, Elphin 50%, Humanum 49%, Nereids 42.5%,
Sylphs 40%. Rules tests 51/51. The Ability Matrix (docs/ability_matrix.md)
lists Conduit and Treetop Watch.

## v0.140.0 (2026-12-16): Cloak breaks on attack; tooltips match the rules

From the Ability Matrix audit (docs/ability_matrix.md):

- Cloak: attacking now breaks Cloak until the start of the Unit's next turn
  (Reactive attacks too). Before, printed Cloak never wore off, so a Cloaked
  Unit could attack every turn and never be attacked back.
- First Strike keeps its rule (a First Strike attacker never takes
  retaliation); its tooltip now says so. The old text described what every
  attack already does.
- Tooltips corrected: Taunt (enemies in range may only attack a Taunt Unit;
  they aren't forced to attack), Poison (lasts until Cleansed or Purged),
  Shield (minimum 1 damage), Ranged and Volley Command (spell range rule).
  Thorns gets a tooltip.
- Ability Matrix added: docs/ability_matrix.md and .csv, and a new tab in the
  Corn Game v2.5 sheet, built from the game code.
- 200 bot games: no meaningful balance change (Nereids 26.3% to 28.8%,
  Leader kills 19.5%, 0 bot errors).
- Two new rules tests. Rules tests: 49 of 49.

## v0.139.0 (2026-12-16): spells reach one hex past their caster

- New spell range rule: a Spell reaches one hex beyond its caster's attack
  range (a melee caster reaches 2, a Range 2 caster reaches 3), unless the
  card states its own range (Scorched Earth: Range 3; Riptide Lure: Range 2).
  Before, spells reached only the caster's attack range, so melee casters
  could only target enemies right next to them.
- One rule function, `spellRangeFor`, now decides spell range everywhere:
  targeting, tile spells, the "why can't I" messages, the threat preview and
  the card text ("within the source's attack range + 1").
- Balance watch (200 bot games, same seeds as the v0.137 baseline): Leader
  kills 16% to 19.5%. Daemons 65% to 72.5% and Nereids 36.3% to 26.3%;
  Daemons gain most, as their many spells were held back by melee casters.
- Fix: game.js and expansion-rules.js had stale cache tags, so browsers could
  keep running an old copy; both are re-tagged.
- New rules test for spell range. Rules tests: 47 of 47.

## v0.138.0 (2026-12-16): New tiles, clearer refusals, calmer board

- New tiles: tick "New tiles (Portal, Ruins, Sanctuary)" under Board in the
  match setup. The terrain seed adds two of the three kinds, each as a mirrored
  pair, so neither side gets a better tile; the same seed always gives the same
  board. The tiles live in the match state, so online matches carry them
  (guests can't change the box, like the other board settings). In 200 bot
  games, 24% ended in a Leader kill, against 16% without.
  - Portal: move onto one to step out of the linked Portal, if it is empty.
  - Ruins: start your turn with a Unit there to draw a card; 2 cards each.
  - Sanctuary: start your turn with a Unit or Leader there to heal 2.
- Refused clicks now say why. The game's message box had been hidden in the
  current layout, so an illegal click (out of range, Spellveil, not enough
  Mana) looked like nothing happened. The reason now shows as a short notice
  above the hand. This was behind "Hellfire Bolt won't cast": spells reach as
  far as the caster's range, and most Daemons are melee.
- Choosing a spell's caster with no legal target in reach says so at once.
- Calmer board: the pulsing yellow "can still act" rings and "N AP" labels are
  gone (tokens already show AP pips). Your Units with nothing left to do this
  turn are dimmed instead.
- `trial-tiles.js` is now `new-tiles.js`; `?trial=` still loads the fixed
  layouts from the A/B trial. New file: `action-cues.js`.
- Rules tests: 46 of 46.

## v0.137.0 (2026-12-16): trial boards for objective tiles

- Three trial boards, off unless you add one to the address:
  `?trial=portal`, `?trial=ruins` or `?trial=sanctuary`.
  - Portal: a linked pair at (-3,3) and (3,-3); moving onto one steps you out
    of the other, if it is empty.
  - Ruins at (-4,0) and (4,0): your Unit there draws a card at the start of
    your turn; 2 cards per Ruins.
  - Sanctuary at the same two tiles: your Unit or Leader there heals 2 at the
    start of your turn.
- The bot heads for these tiles the way it heads for Mana Wells.
- A/B trial of 800 bot games: Portals nearly double games ending in a Leader
  kill (16% to 29%) and start fights sooner, but widen the faction gap.
  Ruins help a little; Sanctuaries make games slower. Full results in
  `docs/ab_trial_tiles_v0_137.md`.
- New file: `trial-tiles.js` (renamed `new-tiles.js` in v0.138.0). Rules tests: 46 of 46.

## v0.136.0 (2026-12-16): hits that feel like hits

- An attacking Unit lunges at its target and springs back.
- Damage pops up over the Unit as a red "-N" (bigger for 4 or more), and the
  Unit flashes; healing pops up as a green "+N".
- A Unit that dies bursts into dust and sparks.
- When a Leader takes damage the board shakes, with a red flash at its edges.
- Works for local play, the bot and online moves alike. With motion turned
  off (sound button, or the system's reduced-motion setting) only the numbers
  show.
- New file: `combat-fx.js`.
- Rules tests: 46 of 46.

## v0.135.0 (2026-12-16): a bigger action feed

- The Action Feed in the Command Rail lists every action of the match
  (it showed only the last 7 lines in a box a few lines high, clipped by an
  older layout rule). It is now up to about half the window tall and scrolls.
- It follows new actions while you are at the bottom. Scroll up to read back
  and it stays put; a "Jump to latest" button takes you back down. Hover a
  shortened line to read it in full.
- New file: `action-feed.js`.
- Rules tests: 46 of 46.

## v0.134.0 (2026-12-16): faster board, quieter zones, peaked mountains

- **Lag fixed.** v0.133's terrain textures were drawn as hundreds of live
  shapes, and the browser repainted them all after every board update
  (about 0.9 s each time). They are now baked once into images and reused,
  and the ground is kept between redraws: a board update is back to about
  30 ms.
- **Player zones** are a faint tint with a thin border, and light up (bright
  border, Unit markers, "Units only" tag) only while you are placing a Unit.
- **Mountains** are raised rock blocks again, with a top that rises to a
  snow-capped point, all inside their own tile.
- **Forests** sit level with the Plains (no earth walls); the trees stay.
- Rules tests: 46 of 46.

## v0.133.0 (2026-12-16): terrain that runs together

- **Continuous terrain.** Plains, Forest, Water, Flood and Mountain ground is
  painted across the whole board instead of one cropped picture per tile, so
  neighbouring tiles of the same terrain run into each other. The thick dark
  borders and coloured rims are gone; a thin grid line keeps the hexes
  readable, and move and attack highlights draw as before.
- **Forests** are stands of small pine and broadleaf trees on a mossy floor,
  with the middle of each tile left clear for a Unit.
- **Mountains** are snow-capped peaks on rocky ground, not raised blocks.
- **Water is still**: no moving rims or ripple lines. Water and Flood get a
  sandy shore and a line of foam where they meet land.
- Rules tests: 46 of 46.

## v0.132.0 (2026-12-16): tile heights, fire as an overlay

- **Tiles have height.** Forest and Building tiles stand a little above the
  Plains; Water and Flood sit a little below. Where a tile is higher than the
  tile in front of it, earth walls hang from its front edge, and the board's
  own edge drops away, so the board reads as a slab of ground. Forests show
  tree tops along their back edge. Mountains keep their tall rock blocks.
  Each tile's flat hex is still its top face and its click area, so clicks,
  move and attack highlights work as before, and the walls follow the board
  when it is turned.
- **Fire is an overlay.** A burning tile keeps its own ground (forest, plains)
  visible under a scorched rim and an ember glow, with flames licking up
  around its edge. The middle stays clear, so a Unit standing in the fire is
  easy to see. The damage badge and rounds-left pips are unchanged.
- Rules tests: 46 of 46.

## v0.131.2 (2026-12-16): Sylph balance pass

Sylphs won 32.5% of drafted bot games (0 of 10 against Nereids), with Gale
(Zephyra) and Storm (Voltaris) the weakest. Changes:

- **Zephyra**: Health 12 to 13.
- **Eyrie** (Nimbus): your Units on a Mountain also heal 1 at the start of your turn.
- **Voltaris**: Health 12 to 13.
- Gale: Gale Dancer 2/5 (was 2/4); Hurricane Djinn costs 6 (was 7).
- Storm: Static Wisp 1/3 (was 1/2); Storm Acolyte 2/4 (was 1/4); Chain Lightning costs 3 (was 4).
- Peaks: Crag Archer 2/5 (was 2/4); Crag Hermit 3/5 (was 2/5);
  Thunderpeak Colossus costs 5 (was 6).

Result: Sylphs win 52.5% with drafted decks (was 32.5%) and 52.5% with the
starter deck (was 42.5%), over 40 games each against the other four factions.
A tried change (Galeforce pushes deal 1 even when the enemy moves) pushed the
Gust-heavy starter deck to 75%, so it was dropped. Zephyra is still the weakest
Leader in drafted games (2 of 7, a small sample).
Rules tests: 46 of 46 (new: Galeforce, Eyrie).

## v0.131.1 (2026-12-16): placeholder art on the board

- Units and Leaders whose paintings aren't saved yet (the new cards and the
  Sylphs) now show their drawn placeholder inside their board token, and the
  Start Match screen uses it for the Sylph Leaders' portraits. Before, both
  asked the server for image files that don't exist yet (harmless 404s).

## v0.131.0 (2026-12-16): the Sylphs, and 15 new cards for every faction

- **A fifth faction: the Sylphs**, winged storm-folk of the mountain peaks.
  45 cards, four Leaders (Zephyra: Gale; Voltaris: Storm; Aeris: Wings;
  Nimbus: Peaks), a starter deck and a draft core. They play differently from
  everyone else:
  - **Flying** Units cross and stand on Mountains; Water costs them 1 AP.
  - **Gust** pushes the enemy you hit; an enemy with nowhere to go (a Unit, a
    Mountain or the board edge) takes a blow instead. Gust spells too.
  - **Static** Units zap the nearest enemy every time you cast a Spell, and
    **Chain** lightning jumps from enemy to enemy.
  - **Perch** Units fight better from a Mountain, and **Cragcall** and Raise
    the Crag make new Mountains (never on Water, Mana Wells, Buildings or
    player zones).
  - **Tailwind** gives the Units next to it +1 AP each turn.
- **15 new cards for each existing faction**, 3–5 per archetype, with new
  keywords: Humanum Phalanx, Warcry, Mend, Steady and Militia tokens; Nereids
  Tidebound, Wellspring and Drag; Elphin Overgrowth, Seedfall, Verdant and
  Sporeburst (Elphin can now grow Forest); Daemons Kindle, Broodborn, Packfury
  and Soulfeed. New spell effects: summon, buff, extra AP, area heal,
  conditional damage, Forest growth and area Flood. They are in draft and
  custom decks; the starter decks are unchanged.
- **Art.** Every new card and Leader shows a drawn placeholder in its
  faction's style until its painting is saved. `docs/art_prompts_v0_131.md`
  has 111 ready-to-paste prompts with their save paths. The art lookup now
  falls back to the placeholder for a painting that isn't saved yet, so
  nothing points at a missing image.
- **Fix: Thorns** no longer hits back from a Unit the attack has just killed
  (the combat forecast already assumed this; found by the rules tests).
- **Rules tests:** 44 (13 new, covering every new keyword and spell effect).
- **Balance (bot simulations).** First Sylph build: 15% wins with the starter
  deck, 8% drafted; they lost almost two Units for every one they killed. Most
  Sylph Units got +1 Health, the Leaders +1 Health, and the weakest Peaks and
  Storm cards were improved (Avalanche, Crag Hermit, Peak Warden, Raise the
  Crag, Thunderclap, Stormcrow, Spark Sentry, Thunderbird Matriarch). Now: 42.5%
  starter (40 games), 37.5% drafted (64 games), inside the range the other
  factions already span; next pass should lift Gale (Zephyra) and Peaks.
- **Starting Mana 2 experiment (not adopted).** 300 bot games each, four
  factions, starter decks. Starting Mana 1: first player wins 54.1%, Leader
  killed in 10% of games, faction spread 33 points. Starting Mana 2: first
  player 46.9%, Leader kills 13%, spread 41 points (Elphin drops to 27%).
  Mana 2 overcorrects the first-player edge and widens the faction gap, so the
  default stays at 1.
- Design notes: `docs/expansion_v0_131.md`.

## v0.130.3 (2026-12-16): rules tests, Last Wish forecast

- New rules test page: `tests/rules.html` (open it from a local server). It
  loads the real game, sets up exact board situations and checks the results:
  combat (damage, retaliation, combat floor, Armour, Shield front and back,
  Thorns, one attack per turn, Taunt, winning), movement (Plains, Water,
  Waterwalk, Flood, Mountains, Flying, AP), Forest cover, turn start (AP,
  Mana, draw), Mana Wells, Poison, flame (damage, the lighter's own Units,
  Flameborn, burn-out, Flood), Last Wish, and 300 random attacks between real
  cards comparing the forecast with what actually happens. 31 of 31 pass.
- Fixed, found by the tests: the combat forecast ignored Last Wish blasts.
  Killing a Daemon with a blast next to you now shows "Last Wish N" in the
  damage you take; a Daemon attacker that dies to retaliation shows its blast
  on the target ("Kills (1 + Last Wish 2)"). The bot uses the same forecast,
  so it now judges these trades correctly too.

## v0.130.2 (2026-12-16): missing art

- An art check of all 185 cards and Leaders found that 117 had their painting
  but no thumbnail and no full card image: every Daemon card, the whole draft
  card pool, the newer Leaders and a few older cards (including the two
  Nereid cards that always showed errors). Views that asked for those showed
  broken images or loaded the 3–4 MB painting for a small hand card.
- Made the 117 missing thumbnails (256×384, same as the others).
  `tools/build_art_manifest.py` now makes a thumbnail for any new painting
  automatically and lists which thumbnails and card renders exist.
- New `art-lookup.js`: if a thumbnail or full card render doesn't exist, the
  game uses the card's painting instead of a broken image.
- After the fix, every image path for every card resolves to a real file,
  and a 4-turn game loaded no missing images.

## v0.130.1 (2026-12-16)

- Fixed: Daemon creatures showed as plain blue discs on the board. The art
  lookup only knew the Humanum, Nereid and Elphin folders and looked for
  Daemon art under "neutral", where it doesn't exist. It now finds
  `assets/art/daemons/`, and for any other faction it uses the folder named
  in the card's own art path, so new factions show their art without code
  changes.
- Daemon tokens have their own colours (dark ember body, orange ring) instead
  of the default.

## v0.130.0 (2026-12-16): tile review

- Burning tiles now look on fire: a glowing ember floor, three animated
  flames and rising sparks, under any Unit standing there. The badge is a
  drawn flame with the damage (2) and pips for the rounds left, replacing the
  emoji. A flame in its last round dims and gets a dashed edge.
- Flood tiles show ripples instead of a text label.
- Buildings (such as an Encampment) get a tent marker in the owner's colour,
  and the Tile panel says what they do.
- Planned tiles not yet in normal matches now each have their own picture:
  Sanctuary, Ruins, Bridge, Road, Grove, Reef, Fortified, Corrupted, Portal,
  Rift, Desolate and Starlit. The Tile panel marks them as planned and says
  what they are meant for.
- Tiles are now set up in one registry in `tile-language.js`. A new tile
  needs one `defineTile` entry (name, picture, rules text, move cost, badge),
  and a new effect such as a hazard needs one `defineEffect` entry.
- Clicking any unit on the board, yours or an opponent's, shows its card in
  the Card Preview ("Viewing · P2"). Before, only your own selected unit
  showed there. Clicking one of your own units shows it again.
- The Tile panel opens only for tiles without a unit, so it no longer
  competes with the Card Preview when you click units.
- Animations respect the game's Motion setting and the system's reduced
  motion setting.

## v0.129.1 (2026-12-15)

- The top-left panel no longer repeats each Leader's mana, hand, deck and
  wells: the portrait banners already show them. The Card Preview gets the
  space.
- The Tile panel now appears only after you click a tile, instead of following
  the mouse and resizing the Card Preview. Close it with ×, Esc, or by
  clicking the same tile again; it also closes when the turn changes.

## v0.129.0 (2026-12-15): tiles that show what they do

- Mountains now stand up off the board as rock pillars with cliff sides, a
  big peak and a shadow, so they read as walls. Hovering one says it is
  impassable unless a Unit has Flying.
- Flame tiles flicker and carry a "🔥2" badge for the damage they deal, with
  two pips for the rounds they have left. The pips empty as the flame burns
  down.
- Empty Water tiles show "+1 AP" (they cost 2 AP to enter), Flood tiles show
  "Flood", and Mana Wells show "+1 Mana".
- New Tile panel under the Card Preview (bottom left). Hover a tile to see its
  terrain rules and its current state: flame (who lit it, the damage, how long
  it burns), Mana Well and who holds it, starting zone, who stands there, and
  whether your selected Unit can move there and what it costs. Click a tile to
  keep it shown.
- Hovering a keyword now explains it: keyword chips (such as Shield or
  Poison (1)) and keyword names inside card and Leader rules text, which are
  now dotted-underlined.
- New file: `tile-language.js`.

## v0.128.1 (2026-12-15)

- game.js clean-up, first pass: removed 25 replaced versions of functions
  that later patches had fully superseded (old match-log and card-database
  exports, bot move/attack steps, spell targeting and others) and 16 helper
  functions nothing used: 19,704 → 19,140 lines. No change to how the game
  plays: 21 seeded bot matches and 37 on-screen states of a scripted game
  come out identical before and after.
- Fix: buttons that are switched on (filter toggles such as "Closer" and
  "Auto: Danger") and the quick-start "Start playing" button had dark text
  on the new bronze buttons; they are gold again.

## v0.128.0 (2026-12-15)

- One version number everywhere, and this log.
- Buttons are drawn in CSS, so the words painted into the old button images
  ("Open Setup", "Play Card") no longer show through.
- Shields: Shield units carry a shield badge with their Shield value at the
  front of the token, and a brighter arc over the three sides Shield covers.
- Combat forecast on the board: with one of your units selected, every enemy
  it can attack shows what the attack does (damage, "Kills", Shield and
  Armour reductions, retaliation, and a warning if your unit would die).
- Leader banners show each player's standing: mana, Mana Wells held, units on
  the board and cards in hand.
- The match log records unit IDs for every attack, damage and death, so
  analytics no longer mix up two units with the same name. Export format 3.

## v0.127.1 (2026-12-15)

- Zone markers no longer hide where units can move: the "Units only" tag shows
  only while placing a Unit, and zone tint never covers a highlighted tile.

## v0.127.0 (2026-12-15)

- Sound effects and movement animation, first pass, with a speaker button in
  the Overlay bar for sound, volume and motion.
- Clicking a unit's portrait while playing a card targets it, instead of
  dropping the card.

## v0.126.0 (2026-12-15)

- Start Match screen tidied, with each player's Leader shown as you choose.
- Your own hand stays visible, and inspectable, when it is not your turn.
- Turn banner over the board, and End Turn glows on your turn.
- Player starting zones marked on the board.
- Match log export rebuilt with correct per-player analytics.
