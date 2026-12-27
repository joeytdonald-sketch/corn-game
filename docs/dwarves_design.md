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
| Aura: 1 Armor | **Forge-Aura**: his Units enter play and start your turns with at least Plate (1), all over the board |
| Units can use armor additive to their strength | **Forged Glory**: Plate is added to Attack, his own too. A Unit with 0 Attack stays at 0, so walls and Armouries don't start hitting |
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

### Not in yet

Dwarves can be played in Versus Bot, local and online matches and the deckbuilder. They are not in Harvest Run or the card packs: one Leader and 31 cards is too few to draft from.

### Open questions for the next two

- **Magda**: "transform a tile into a ..." has a blank in the notes. A Watchtower or High Ground tile would fit "a regular mountain and also Range +3".
- **Skidbladnir**: a Leader that is equipment has no body to attack while it is worn, so how it loses the game has to be decided. 15 Legend Tokens would be the first win in the game that isn't a Leader kill.
