# Dwarves: design

## The user's first commanders (27 December 2026, their own words)

> **Motsognir, Forged Glory** - Armor 3 Aura: 1 Armor. Units can use armor additive to their strength. Each time a unit
> engages combat, reduce armor -2. When a unit's armor is broken, give +1 movement. Sacrifice Dwarven Construct and Create
> Dwarven Armory (Aura: Radius 2, All units have +3 Armor
>
> **Magda, Castellan Creator** - Allied units on mountain tiles gain +2/+2. Armor 1. Once per turn, Magda can activate one of
> the following effects.
> Terraform - Magda can transform a tile into a , Units gain the effects of a regular mountain and also Range+3.
> Level - Magda can turn a tile barren. Deal 3 Dmg to all enemy units in radius +1.
>
> **Skidbladnir, Hero's Blessing** (Equipment Creature Commander, Movement 0) This Unit is also an equipment. You can attach
> this unit to any Dwarven Unit. This card may be attached at no cost. Attached unit gains +2/+2, Armor +2, Haste,
> Mountainwalker, Double Strike, Cleave. While a unit this commander is attached to dies, attach it to another unit and gain
> a Legend Token. If you get 15 Tokens, you win the game.

## What was built first: Motsognir (v0.196)

Motsognir came first because Magda and Skidbladnir both lean on what he brings: armour that wears off, and Constructs.

### How his text was read

| The user's words | In the game |
| --- | --- |
| Armor 3 | **Plate (3)**. The game already has Armour, which never wears off, so the kind that does got its own name. It blocks the same way: X less damage a hit, half the hit at most |
| Aura: 1 Armor | **Forge-Aura**: his Units enter play and start your turns with at least Plate (2) (1 until v0.214), all over the board |
| Units can use armor additive to their strength | **Forged Glory**: Plate is added to Attack, his own too. At most +3 since v0.202.1. A Unit with 0 Attack stays at 0, so walls and Armouries don't start hitting |
| Each time a unit engages combat, reduce armor -2 | After every fight, attacking or attacked, a Unit loses 2 Plate |
| When a unit's armor is broken, give +1 movement | **Unburdened**: when Plate reaches 0, the Unit gains 1 AP, at once on your turn or at the start of your next one. AP is what Units move with |
| Sacrifice Dwarven Construct and create Dwarven Armory | **Raise the Armoury**: 1 AP, once a turn. The Armoury (0/6) stands where the Construct stood |
| Aura: Radius 2, all units have +3 Armor | When raised and at the start of your turn, your Units within 2 are filled up to 3 more than their own Plate. Two Armouries don't add up |

Two limits were added: no Unit holds more than 6 Plate, and an Armoury can't be turned into another Armoury.

### The deck

50 cards, 31 different: 33 Units, 15 Spells and 2 Artifacts. Four small themes, so Magda and Skidbladnir have something to build on:

- **Forge**: Smith, Refit and the Plate Spells. Plate goes up, wears off, and comes back.
- **Works**: Dwarven Constructs. They shrug off Poison, feed Raise the Armoury and can be scrapped for cards.
- **Reckoning**: Units that hit harder at whoever has killed one of yours, and Settle the Score, which finishes them.
- **Hold**: walls, tunnels and Wells. Stonewalk Units go over Mountains, which is where Magda wants them.

**Every Hammer at Once** (v0.206, the user's call): Spell Ward doesn't halve it, so 8 Plate is 8 damage to a Leader. As a Saga it is still cast by
Motsognir himself, wherever he stands, but its target only has to be within 2 tiles of any of his Units with Plate. 8 damage at most (it was 10): in
trials the longer reach took him from 41% to 58% at 10, and he scored 54% at 8. `CornDwarves.tuning`: `hammersReach`, `hammersMost`.

### Where they can be played

Everywhere since v0.199.0: Versus Bot, local and online matches, the deckbuilder, Harvest Run and the card packs.

In Harvest Run:

- **Patron:** the Grandmother of Mountains. **Quest:** settle 2 scores in an act (destroy an enemy that has destroyed one of your Units).
- **Faction Enchant:** Hearthforged, +2 Plate.
- **Story:** the scythes the harvest country never paid for come home by themselves; the corn has been copying Dwarf tunnels; a Dwarf door with
  its bolts on the outside stands under the storm. The Dwarves never gave the Harvest Mother a Mask: they made the pins that hold the six on,
  and charged for them. So there are still six Masks, and "Wearer of All Masks" still asks for the six factions that gave one.
- **Boss Saga:** Every Hammer at Once for Motsognir and Skidbladnir, Bring Down the Mountain for Magda.
- **Skidbladnir:** the Oaths of Might, the Road and Reach go to whoever wears him. The Ash Tyrant's cage takes him off his wearer.
  His fifteenth Legend Token brings the boss down, so its ending plays.
- **As enemies:** Dragons in a warband sleep as usual, an Elite's Champion never does, and no Dragon is picked as the quarry of a Hunt.

## Magda and Skidbladnir (v0.197)

The user's go-ahead: "Build both", on the rules proposed in chat. Both are in `dwarf-leaders.js`.

### Magda, Stonecaller (Castellan Creator until v0.216) (2/12, Move 2, Spell Ward)

31 Dec 2026, the user: "Magda effect needs to be more geomancer … castellan creator is a bit odd?" The name, words, strike and pictures
changed; the rules did not. Terraform is now Raise, Level is Sunder, a Watchtower is a Stone Spire. Motsognir and Skidbladnir stay as they are.

v0.217, with the user's yes: a third choice, **Shift**, slides a Mountain or Stone Spire one tile with her own piece on it.

| The user's words | In the game |
| --- | --- |
| Allied units on mountain tiles gain +2/+2 | **Mountain Hold**. Her Units can also walk onto Mountains for 1 AP, or most of the faction could never use it. Stepping down takes the bonus away but never kills. **v0.203: +1/+1**, because +2/+2 with a 3-damage Level won her 27 of 29 test games |
| Armor 1 | Plate (1) |
| Once per turn, one of the following effects | 1 AP, once a turn, on a tile within 3 of her **or of a Watchtower one of her side's pieces holds** |
| Terraform: transform a tile into a ... | A **Watchtower**. The blank in the notes was filled with this name. It counts as a Mountain, any piece can climb it for 1 AP, and whoever stands on it has +3 Range (**+2 since v0.203**: Range turned out to be what won her games). The enemy can take it |
| Level: turn a tile barren, 3 damage to all enemy units in radius +1 | As written, Leaders included. Mountains, Forest, Watchtowers and Flames go; Water stays. **v0.203: 1 damage**: with 2 she still won 25 of 38 test games |

Watchtowers can't be raised on Water, a Mana Well, a building, a player's zone or under an enemy. The reach from held Watchtowers was added after the first test games: without it she had to walk to the front herself, or never built.

### Skidbladnir, Hero's Blessing (1/15, Move 0, Spell Ward, Plate 2)

| The user's words | In the game |
| --- | --- |
| This Unit is also an equipment, attached at no cost | **Hero's Blessing**: free, once a turn. He and the Unit become one piece on one tile |
| +2/+2, Armor +2, Haste, Mountainwalker, Double Strike, Cleave | The same: +2/+2, +2 Plate (renewed each turn), Haste, Stonewalk, Double Strike, Cleave |
| (the user asked) He still takes damage of the attached unit perhaps? | He takes **half** of what his wearer takes, rounded down, so 1 damage does nothing to him. (It was rounded up at first; many small hits wore him down) |
| When the unit dies, attach it to another and gain a Legend Token | As written: the nearest Unit, fighters before walls. He also gains one for each enemy Unit his wearer destroys, or 15 would be out of reach |
| 15 Tokens, you win the game | **Living Legend**. The first win in the game that isn't a Leader kill. **v0.203: 16 Tokens**: with 15 he scored 73% in the test games, with 17 39%, with 20 41% |
| (not in the notes) nobody left to wear him | He lies where the last one fell, can't move, and can be attacked directly |

**Double Strike** hits twice; the enemy strikes back once, after the second hit, and Plate wears off once.

### Their cards

15 new ones, 8 for Magda (heights) and 7 for Skidbladnir (saga). Each deck is 50 cards built on Motsognir's 31.

- **Heights**: Units that already climb (Stonewalk, Perch), and Spells that raise Mountains or bring them down. Saga: Bring Down the Mountain.
- **Saga**: Units worth more dead than alive. **Bequest (X)**: when it dies, your nearest Unit gains +X/+X. A Good Death makes one happen on purpose, for a token.

## Dragons (v0.198)

The user's idea: dwarves and dragons as one faction. The Dwarves dug too deep and found them asleep. They don't own the dragons;
they pay for them. The aim is 10 to 12 dragon cards of the 90. The first 8 and the reasons for each number are in
`docs/dwarves_dragons_first8.md`; the code is in `dwarf-dragons.js`.

- **What makes them Dwarf cards**: Plate wakes them, a Dwarf dying close by wakes them, and they sleep on Mountains.
- **What balances them**: a big body for its cost that does nothing for one to three turns and doesn't strike back meanwhile.
- **Settled while building**: Motsognir's Forge-Aura and the Armoury don't wake a Dragon (they fill Plate up to a line, every turn).
  A Dragon woken on the turn it was played can't use its Breath that turn, the same as attacking.
- **To watch**: Motsognir's Units add Plate to their Attack, Dragons too. The One We Dug Around (7/10) can reach 13 Attack that way,
  more than most Leaders have Health.

**Trial games** (27 Dec, bot against bot, all 12 usual opponents from both seats, 24 games, only Leader kills count):

| Motsognir's deck | Won | Lost | No kill |
| --- | --- | --- | --- |
| Before the dragons | 5 | 5 | 14 |
| With the dragons | 6 | 7 | 11 |

No real difference at this number of games. Every dragon card gets played (The One We Dug Around in 19 of 24 games: 5 won, 3 lost, 11
no kill), and the bot used Breath 20 times. The feared 13-Attack finish did not decide games. Unlucky match-ups stay the Sylphs and
Nyx'a. Still open: almost half of his games end without a kill.
