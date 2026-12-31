# Unity parity reference: the gap list

This answers the Unity gap list with what the **web game actually does** (v0.152.5).
Each entry gives the exact rule as the JavaScript implements it, where that code lives,
and scenarios to check against. Where this file and the catalog's rules text disagree,
this file (the code) wins.

General engine rules that several entries depend on:

- **Turn player resolves first.** At the start of a player's turn, everything that player's
  own effects do (heals, Verdant, Flameborn healing, Zone, Tailwind expiry, etc.) happens
  first. Poison upkeep and Flame damage are held and dealt **after** them, only to Units
  still alive, then dead Units are cleaned up. (`roster-v0152.js`, the outermost `startTurn`.)
  So a 1-Health poisoned Unit healed to 3 at turn start ends on 2, alive.
- **Spawn sources are checked in this order**, first match wins: the normal own-zone rule
  (`game.js spawnSourceFor`), then Surfacing → Rootgate → Tidegate → Skydrop → Muster
  (`spawn-paths.js`), then Hellgate → Molten Crown (`hellfire.js`), then Stormgate →
  Rootcall (`roster-v0152.js`). The source matters because only the chosen source's cost
  is paid (a tile that is in your zone **and** next to Darius does not spend his AP).
- **"Next to"** = hex distance exactly 1. **"Within N"** = distance ≤ N. **"Empty"** = no
  living Unit on the tile. Mountains can never be spawned on.

## Priority

Abilities on the ten playable Leaders or in the 17 supported decks come first. Two items on
the gap list belong only to **archived** Leaders and can wait: **Moonpath** (Sylvae) and
**Skydrop** (Aeris).

| Ability | Who has it now | Priority |
|---|---|---|
| Muster | Darius | high |
| Rootcall | Oakheart | high |
| Tidegate | Ondine | high |
| Stormgate | Voltaris | high |
| Molten Crown | Karzul | high |
| Grace, Eclipse | Seraphine | high |
| Holyfire | Templar, Paladin (Humanum Units) | high |
| Skirmish | every non-Leader Ranged Unit (a general rule) | high |
| SlayerHeal, SlayerAttack | various Units | high |
| Saga | 9 Spells | high |
| Elder / Burning Pact | Daemon Elders, Daemon Leaders | high |
| Blow (Gust push) | Zephyra, Sylph gust Spells | high |
| Flame tiles | Daemons | high |
| Tailwind tiles | Sylphs | high |
| Surfacing | Pearl Diver (Thalassa deck) | medium |
| Rootgate | Mistwalker (Oakheart deck) | medium |
| Moonpath, Skydrop | archived Leaders only | low |

---

## Deployment

### Muster (Darius) — `spawn-paths.js`
- Legal (v0.195): a Unit card on an empty tile at distance 1 from a living own Leader with Muster
  who has `remainingAP >= 1`, is not expended and has mustered fewer than 2 times this turn.
- Cost: 1 AP of the Leader. The count is kept on him (`musterTurn`, `musterCount`).
- Not consumed if the tile was already legal by the normal zone rule.
- v0.207: the Unit gains Shield 1 after it has entered play, if its own Shield is 0 (an aura's doesn't count). Imperial Guard has
  been worked out by then, so no +1/+1 for it.
- Scenarios: (1) Darius with 2 AP → tile next to him legal, after the play his AP is 1, after a second 0;
  (2) Darius moved 1 step → still legal while he has 1 AP; (3) 0 AP, or a third time in a turn → not legal;
  (4) tile in own zone and next to Darius → play does not spend his AP.

### Tidegate (Ondine) — `spawn-paths.js`
- Legal: any **empty Flood** tile anywhere on the board, if you have a living Leader with
  Tidegate. No distance limit.
- Effect: after the Unit enters, the Flood tile is consumed (`consumeFloodTile`: returns to
  the terrain it had before it flooded).
- Scenarios: Flood far from Ondine is legal; after the play the tile is no longer Flood;
  plain Water is **not** legal via Tidegate.

### Stormgate (Voltaris) — `roster-v0152.js`
- Legal (v0.214): a Unit card on any empty tile that holds one of **your own Tailwinds**
  (`state.tailwindTiles` entry with `owner === you`), while a Leader of yours with Stormgate
  lives. No distance limit, like Tidegate; before v0.214 only at distance 1 from him.
- Effect: that Tailwind is removed after the play. No AP cost; no per-turn limit beyond the
  Tailwinds you have.
- Scenarios: own Tailwind next to Voltaris or far from him → legal, Tailwind gone afterwards;
  enemy Tailwind → not legal; own Tailwind under a Unit → not legal.

### Rootcall (Oakheart) — `roster-v0152.js`
- Legal (v0.195): a Unit card on an **empty Forest** tile within 2 of a living own Leader
  with Rootcall. No cost, no per-turn limit.
- Checked only if no earlier source (zone, Stormgate, …) already makes the tile legal.
- Scenarios: Forest at distance 1 or 2 from Oakheart legal; Plains next to him not; Forest at distance 3 not.

### Surfacing (card keyword, Pearl Diver) — `spawn-paths.js`
- Legal: this card on an empty **Water or Flood** tile within **2** of any of your living
  Units (Leader included). Flood is **not** consumed.

### Rootgate (card keyword, Mistwalker) — `spawn-paths.js`
- Legal: this card on an empty **Forest** tile within **2** of any of your living Units.

### Molten Crown (Karzul) — `hellfire.js`
- Legal: a Unit card on an empty tile that is **aflame** (any owner's Flame), if you have a
  living Leader with MoltenCrown **and** the number of burning tiles on the board is at least
  the card's toll.
- Toll by the card's Mana cost: **1–3 → 1, 4–6 → 2, 7+ → 3.**
- Not legal on fire Karzul lit by moving this turn (Lava Stride; `flames[k].hotV205`). Fire that burned before he walked there is fine.
- Effect, only if the play succeeds: put out the entered tile, then the `toll − 1` other
  burning tiles nearest to **him** (ties: nearest the entered tile, lower q, lower r). v0.205: the
  new Unit then lights its own tile again if it is Flameborn; the other tiles stay out.
- Scenarios: 5-cost Unit with only 1 burning tile on the board → not legal; with 2 → legal,
  both put out; three fires next to him and one far off, 5-cost Unit onto one of the three → two of his go (one is back if the Unit is Flameborn), the far one stays.

### Karzul fights (Lava Stride, King's Heat, Molten Blade, Molten Shield) — `molten-king.js`
- Lava Stride: after any move of his, the tile he left (if empty) and the tile he reaches are lit (normal duration) if they can burn and are not in any player zone. Both are too hot to play Units on until his next turn, unless they burned before.
- King's Heat: Attack + number of the 6 tiles next to him that burn (cap 6), whoever lit or stands on them.
- Molten Blade: his hits (attack and retaliation) take no reduction from Armour, Shield or Plate, printed or granted (auras, Mountains, Phalanx, another Molten Shield). Nothing is stripped; Plate still wears 2 after the fight. Silence stops it.
- Molten Shield: each of the 6 sides is a 60° wedge from his centre. If the tile next to him on that side burns, a hit from inside
  the wedge, at any range, is reduced like Shield (1). On the line between two sides either will do. Retaliation counts too.

### Moult (Hydra Hatchling) — `moult.js`
- Legal: a Unit card with Heads onto your own living Hydra Hatchling. Cost: card − 1, at least 1.
- Effect: the Hatchling leaves the board (no death, no graveyard, no Last Wish). The new Unit enters on its tile at full Health with:
  the difference in Attack, Health and Move between the Hatchling and its card, up or down; its extra Range and keywords; Heads + what it had grown (at most 3, or the card's own);
  its Artifacts and buff notes; its remaining AP; its facing; a copy of all its statuses
  (Poison, Stun, Root, Fused… with the turns they have left). It can attack this turn, unless the Hatchling was made this turn: then it is Arriving too.
  Attacks the Hatchling already made this turn do not count against it.

### Hellgate (card keyword) — `hellfire.js`
- Legal: an empty tile with **at least 3 burning neighbours**; Water and Mountain neighbours
  are ignored (they can never burn). No toll.

### Moonpath (archived: Sylvae) — `spawn-paths.js`, low priority
- Once per turn per player: one of your Units standing in Forest may move to any other empty
  Forest tile at distance > 1, paying that tile's normal movement cost. Resets each turn.

### Skydrop (archived: Aeris) — low priority
- Your **Flying** Unit cards may be played on an empty tile next to a Leader with Skydrop.

---

## Leader abilities and general rules

### Saga — `finishers.js`
- A Saga Spell can only be cast with your **Leader as the source** (other Units are removed
  from its legal sources). If the Leader can't act (e.g. Stunned), the Spell can't be cast.
- The 9 Saga Spells: daemon_the_burning_pact, elphin_the_world_tree_awakens,
  humanum_legions_march, nereid_call_of_the_old_god, sylph_heavens_wrath,
  daemon_conflagration, elphin_wrath_of_the_wildwood, humanum_judgement_of_dawn,
  sylph_storm_front. (The catalog marks them with `keywords.Saga`.)

### Finisher conditions (Saga Spells with `finisher`) — `finishers.js`
Board share counts **main-board cells only** (`mainBoardCells`).

| finisher | Condition | Legal targets |
|---|---|---|
| pact | ≥ 3 of your Elders on the board | one of your Elders |
| worldtree | Forest ≥ 30% of the board | per card |
| oldgod | Water + Flood ≥ 50% | per card |
| wrath | ≥ 8 non-finisher Spells in your graveyard | per card |
| legion | ≥ 4 of your Units in one connected group (any living Units, adjacency chain) | a Unit in such a group |

### Elder and The Burning Pact — `finishers.js`
- Your Elders = your living Units with the **Elder** keyword **plus your Leader if your
  faction is Daemons** (v0.151). So Malgrith or Karzul + 2 Elder Demons = 3.
- Effect: take the convex hull of your Elders' board positions; every playable tile inside
  it is set aflame (owner = you) for **3 rounds** (`until = turnNumber + 3`) instead of the
  normal 2. Water and Mountain don't burn; Flood is boiled off.

### Grace (Seraphine) — `playtest-v0151.js` (`healUnit` wrapper)
Applies while you have a living Leader with Grace. On **any heal of one of your Units with
amount > 0** (even one that restores nothing because it is at full Health):
- It gains **Shield** if it doesn't already have it.
- **Overheal:** if the heal amount is greater than its missing Health, then after the normal
  heal it gains **+1 Attack, +1 max Health and +1 Health**. Once per turn per Unit
  (`graceKey = turnKey()`), and at most twice in the match (v0.195, `graceCount`).
- Holyfire (below) triggers only on Health actually restored (> 0).

### Eclipse (Seraphine) — `playtest-v0151.js`
- A button on the action rail. Costs **10 Mana**, **once per match**, needs a living Leader
  with Grace. Sets `players[you].eclipse = true` **for the rest of the match**.
- While on: your **healing Spells** may also target enemies within the card's
  `targetRange` (default 2) of the chosen source, not Cloaked. A heal effect on an enemy
  deals **2× the heal amount as damage** instead (source = the caster).

### Holyfire (Templar, Paladin) — `playtest-v0151.js`
- Trigger: when a Unit with Holyfire is healed, it deals damage equal to the amount healed
  to one enemy within 2 that is not Cloaked.
- **The player chooses the target** (v0.152.2). Queue `{unitId, amount}`; while a choice is
  pending, every other action (select, move, end turn) is blocked; the player may **Skip**.
- Chosen automatically (weakest target) only when: there is exactly 1 legal target, or the
  Holyfire Unit's owner is **not** the active player (off-turn heals), or the owner is a bot
  seat.

### Skirmish (general rule for Ranged Units) — `playtest-v0151.js`
- Applies to a **non-Leader** Unit that has the Ranged keyword or range ≥ 2.
- If it is **next to an enemy** when it takes a 1-tile step whose normal cost is > 0, that
  step costs **0 AP**. Any direction. Once per turn per Unit (`skirmishKey`).

### Slayer — `game.js applySlayer` and the combat hit
The catalog has two separate keywords. Implement both; there is no plain "Slayer".
- **SlayerHeal (X):** heals **1 every time its attack deals damage** (if hurt), **and**
  heals X more when it kills.
- **SlayerAttack (X):** on a kill, **+X Attack and +1 max Health and +1 Health**, permanent.

### Blow (Gust push) — `expansion-rules.js gustPush`
- Direction: the neighbour direction that best continues the line from the source through the
  target (largest dot product). Pushes go in a straight line and never slide sideways.
- For each step: if the next tile is off the board, a Mountain or has a Unit, the push stops
  and that is a **blow**:
  - The pushed Unit takes the blow damage **only if it is an enemy** of the pusher.
  - A Unit it was slammed into takes the same damage **only if it is an enemy** of the pusher.
  - Blow damage is **1, or 2 if the pusher has a Leader with Galeforce** (Zephyra).
- Tailwind is left on each tile the target leaves if the effect says so or the pusher has
  Galeforce.
- Scenarios: push an enemy into your own Unit → enemy takes 1, your Unit 0; into another
  enemy → both take 1; into the edge with Zephyra → 2.

---

## Tiles

### Flame — `daemons.js`
- `ignite(pos, by)`: can't burn Water or Mountain or off-board. Flood **can** burn and is
  boiled off first (returns to its old terrain). Stored as `{until: turnNumber + 2, by}`.
- Burn-out: a Flame is removed once `turnNumber > until`, or if its tile can't burn.
- Flooding a burning tile puts the Flame out.
- At the start of a player's turn, for each of **their** Units standing in Flame:
  - Flameborn → heal 1 (if hurt).
  - Otherwise, if the Flame was lit by **another** player → 1 Flame damage
    (held until the turn player's own effects resolve; see the general rule).
  - Your own Flame never hurts you.

### Tailwind — `expansion-rules.js`
- Stored `{q, r, owner, turns: 2}`. Re-blowing an existing Tailwind takes it over and
  resets it to 2.
- Can't be on a Mountain or off-board.
- Each of the owner's Units may move onto an own Tailwind **once per turn for 0 AP**
  (`tailwindUsed[unitId]`, reset each turn).
- Expiry: at the start of the **owner's** turn, `turns -= 1`; removed at 0. So it lasts
  until the start of the owner's turn after next.
- Consumed by Stormgate (see above).

---

## How to prove parity

`tests/rules-tests.js` runs 51 board scenarios against the real web game
(`/tests/rules.html`, all pass at v0.152.5). Port those first; then add one test per bullet
marked "Scenarios" above. If a Unity result differs, the web game is the reference unless the
difference is a bug you report back.
