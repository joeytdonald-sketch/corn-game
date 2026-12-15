# Deck review and deckbuilding rules — v0.115 proposal

Source: the live card data (`CARD_DB`, `DECK_DB`, `KEYWORD_DB`) in this build, 65 cards and three locked 30-card starter decks. These are proposals: nothing here is applied to the game yet, and every number should be checked in playtests (or a bot-vs-bot simulation) before it's locked.

## The starter decks at a glance

| | Humanum | Nereids | Elphin |
|---|---|---|---|
| Units / Spells / Artifacts | 18 / 9 / 3 | 18 / 12 / 0 | 19 / 11 / 0 |
| Mana curve (1 / 2 / 3 / 4 / 5 / 6+) | 4 / 11 / 7 / 4 / 1 / 3 | 4 / 15 / 8 / 3 / 0 / 0 | 3 / 14 / 9 / 2 / 2 / 0 |
| Most expensive card | 10 (Excalibur) | 4 | 5 |
| Average card cost | 3.0 | 2.33 | 2.53 |
| Unit stats per mana (Atk+HP ÷ cost) | **2.42** | 2.14 | 2.15 |
| Ranged units / Taunt units | 4 / 4 | 6 / 2 | 7 / 6 |
| Copy pattern | 10 doubles, 10 singles | 8 doubles, 14 singles | 10 doubles, 10 singles |
| Leader | Darius 2/12, Shield | Thalassa 2/12, three abilities | Faelan 2/11, Ranged (3) |

## The five biggest problems

### 1. There is no late game
Mana climbs to 10 (plus Mana Wells), but Nereids have nothing above 4 and Elphin nothing above 5. From about turn 6 every player can play their whole hand each turn, so mana stops being a decision and games turn into whoever drew more cards. Humanum's only real top end is Divine Blessing (6) and Excalibur (10).

**Fix:** give each faction 2–3 finishers at 5–7 mana (specific cards below). The alternative, capping mana at 7, is simpler but throws away the Mana Well design.

### 2. Armour is the biggest balance risk
The average unit has 2 Attack. Armour reduces every hit by its value, so **Armour 2 makes a unit nearly unkillable in combat**: a 2-Attack unit deals 0 to it, a 3-Attack unit deals 1. Humanum stacks it:
- Cataphract (4 mana): 3/5, Shield **and** Armour 2. With Shield in its front arc, most units can't hurt it at all.
- Aegis (2 mana): gives any unit Armour 2 and Thorns 1.
- Bastion Knight, Royal Commander and Rallying Standard add Armour 1 each.

**Applied in v0.117: every hit deals at least 1.** An attack or retaliation from a Unit with at least 1 Attack always deals at least 1 damage after Shield and Armour (0-Attack units still deal 0). This was chosen over capping Armour at 2 because a cap still lets a 2-Attack unit deal 0 to Armour 2, and most units have 2 Attack. The minimum also repairs Poison, which is only applied when an attack deals damage: every hit now lands it. The attack, both combat forecasts and the bots' planning all use the same rule. Spells and Poison ticks already ignore Armour and are unchanged.

With the minimum in place, the Cataphract and Aegis nerfs below are optional: a Cataphract with Aegis now takes 1 per hit instead of 0, so swarms, spells and Silence can deal with it. Decide after playtests. If heavily armoured units still dominate, add a cap at 3 rather than 2.

### 3. Elphin's signature keyword does nothing
The glossary says it outright: *"Forest currently has no base movement penalty"*. So Forestwalk is blank text on 8 Elphin cards and their leader. By contrast, Water costs 2 AP to enter, which makes Waterwalk real.

**Applied in v0.117: Forest hides, Water slows.** A movement penalty would have made Forest a copy of Water, so Forest became the hiding terrain instead. A non-Leader Unit with Forestwalk standing on Forest is hidden:
- enemy Spells can't target it (Cleanse and Purge still can, as with Cloak);
- enemy attacks, Reactive attacks and Absorb can only reach it from an adjacent tile.

Silence, Nullify or a suppressed Cloak remove the cover, and Forest still has no movement penalty. Leaders are left out, because a Ranged Leader that can't be shot or targeted would be very hard to beat; revisit after playtests. Hidden units show a green glow and dashed ring on the board. This gives Elphin an ambush identity, makes Forest tiles worth contesting, and keeps forest maps playing differently from water maps.

### 4. Leaders are lopsided
Thalassa has three abilities (Spellveil, self-heal on Water, and Call the Tide to create Flood). Darius has only Shield. Faelan has Ranged (3) and 1 less Health: a ranged Leader that chips away from safety is strong in a game where the Leader is the win condition.

**Fix:** give each Leader exactly one passive and one Expend ability, in mirror form:
- **Darius**, *Rally* (Expend): adjacent allied Units gain Shield and +1 Attack until your next turn. A formation leader.
- **Thalassa:** as now, but drop Spellveil or the heal (one passive, not two).
- **Faelan**, *Grow the Wilds* (Expend): turn a non-Water tile within Range 2 into Forest. This mirrors Call the Tide and feeds the Forest rule above. Reduce him to Ranged (2) to keep his chip damage in check.

### 5. Names that don't match what the card does, and copies of other cards
| Card | Problem | Proposal |
|---|---|---|
| Field Chaplain (Humanum, 2) | A chaplain with no healing: just a 1/3 with Ranged (2). | "Expend: Heal (2) an adjacent ally." |
| Grove Healer (Elphin, 3) | A healer with no heal: a 1/4 with Forestwalk. | "At the start of your turn, Heal (1) allies within Range 1." |
| Siren of Silence (Nereids, 3) | Named for Silence, has only Ranged (2). | "Expend: Silence (1) an enemy within Range 2." |
| Tide Hexer (Nereids, 4) | 2/4 with Ranged (2). Strictly worse than Undertow Adept (3 mana, 2/3, Ranged 2, Waterwalk). | "Ranged (2). Attacks apply Root (1)." Keep at 4. |
| Starbloom Mystic (Elphin, 4) | 2/4 with Ranged (2). Worse than Moonbow Adept (3 mana, 2/3, Ranged 3). | "Ranged (2). Your spells cost 1 less while it's on Forest." Elphin's spell-support piece. |
| Thicket Grasp vs Binding Roots (Elphin, 2) | Identical cards (Root 1). | Thicket Grasp becomes "Root (1) every enemy adjacent to a Forest tile within Range 3", the area version. |
| Floodblade Duelist vs Brineblade Rogue (Nereids, 3) | Same body; Floodblade is the worse of the two and unused. | Floodblade: "+2 Attack while standing on Flood." Gives Call the Tide a payoff. |

## Faction-by-faction changes

### Humanum: the disciplined shield line
**Theme:** formations, Shield arcs, equipment, holding ground. It's already the most coherent faction; the problems are efficiency and Armour.

| Change | Why |
|---|---|
| Cataphract: Armour 2 → **1** *(optional since v0.117)* | See Armour above: the 1-damage minimum already stops it being immune. |
| Aegis: Armour 2 → **1** (Thorns stays) *(optional since v0.117)* | Two mana for Armour 2 on any unit is very efficient, but no longer creates immunity. |
| Legionnaire: 2/4 → **2/3** | 2 mana for 6 stats plus Shield is well above the curve (2-drops elsewhere are 4–5 stats). |
| Excalibur: 10 → **7 mana, and +2 Attack** | At 10 mana for keywords alone it's rarely worth playing; at 7 it's the faction finisher. |
| Divine Blessing: Heal 3 ×3 → **Heal 3 ×2**, stays 6 | 9 healing on a 12-Health Leader effectively undoes most of a turn's damage. |
| Field Chaplain: add healing (see above) | Name and theme. |
| **New: Shield Wall** (Spell, 3) | "Allied Units in a line of three gain Shield (2) until your next turn." Rewards formations. |
| **New: Lion Guard Captain** (Unit, 6) | 4/6, Shield. "Adjacent allies gain +1 Attack." A non-Armour finisher. |

### Nereids: tide control and repositioning
**Theme:** Water/Flood terrain, Push/Pull, Stun, slipping out of reach. They have the most spells and the lowest stats, which fits a control faction, but nothing ends the game.

| Change | Why |
|---|---|
| Tideguard: 1/5 → **2/5** | Their only real Taunt wall is worse than Humanum's Oathkeeper (2/5 Shield Taunt, same cost). |
| Siren Song (Stun 1, 3 mana) → **2 mana** | Drowning Grip already does Stun + 1 damage for 3. |
| Siren of Silence, Tide Hexer, Floodblade: rework (see above) | Name/duplicate fixes; brings two unused cards into the deck. |
| **New: Leviathan of the Deep** (Unit, 6) | 5/6, Waterwalk. "When played on Water or Flood, Push (1) every adjacent enemy." Finisher that rewards flooding. |
| **New: Maelstrom** (Spell, 5) | "Flood a tile and all tiles around it. Enemies there are Stunned (1)." Area control top end. |
| Thalassa: keep one passive (see Leaders) | Parity. |

### Elphin: the forest ambushers
**Theme:** Forest terrain, Poison, Root, Ranged, healing. The Forest rule fix carries most of the weight here.

| Change | Why |
|---|---|
| **Rules (applied in v0.117): Forestwalk units on Forest are hidden** | Makes Forestwalk do something on 8 cards; Elphin plays as ambushers. |
| Forest Ambush: "Deal 2" (3 mana) → **"Deal 3 to a unit on or next to Forest"**, stays 3 | It's worse than Tidal Bolt (2 damage for 2) with no upside. |
| Grove Healer, Starbloom Mystic, Thicket Grasp: rework (see above) | Name/duplicate fixes. |
| Wildwood Sentinel: Armour 1 → **"Regenerate: Heal (1) at start of turn on Forest"** | Keeps Elphin off the Armour axis so factions feel different. |
| **New: Heart of the Grove** (Unit, 6) | 3/7, Taunt, Forestwalk. "At the start of your turn, turn an adjacent tile into Forest." Late-game engine. |
| **New: Nature's Wrath** (Spell, 5) | "Deal 2 damage and Poison (2) to every enemy on or next to Forest." |
| Faelan: Ranged 3 → **2**, add Grow the Wilds | Leader safety and parity. |

## Deckbuilding rules

### Recommended rules (hard limits the deck builder enforces)
1. **Exactly 30 cards.** With a 5-card opening hand and 1 draw a turn, a typical 10–12 round game sees about half the deck. That's enough variety without making key cards a lottery.
2. **One faction per deck, plus Neutral cards** once they exist.
3. **At most 2 copies of any card.** It keeps decks consistent and guarantees at least 15 different cards in every list.
4. **At most 1 copy of a Legendary card.** Tag the big swing cards as Legendary rarity: Excalibur, Divine Blessing and each faction's new 6-drop. The data already has a `vanity.rarity` field to hang this on.
5. **At least 14 Units.** The Leader is the win condition, so a deck that can't hold the board loses on its own. This stops all-spell decks from creating degenerate games.
6. **At most 4 Artifacts.** Equipment piles onto one unit, so too many creates all-or-nothing turns.

### Guidelines for starter decks (not enforced)
| Slot | Target | Notes |
|---|---|---|
| Units | 16–19 | Control factions (Nereids) sit at the low end. |
| Spells | 9–12 | At least 3 removal or damage spells. |
| Artifacts | 0–3 | Humanum's identity; others can have 0. |
| 1–2 mana | 12–15 | Early plays. Currently 15–19, which is too front-loaded. |
| 3–4 mana | 9–11 | The middle turns. |
| 5+ mana | 4–6 | Finishers. Currently 0–4, which is the late-game gap. |

### Rarity as a second lever (optional)
If you want deckbuilding to feel more like a card game, use rarity for copy limits instead of rule 3 alone: **Common up to 3, Rare up to 2, Legendary 1.** That adds deck customisation, but it needs a bigger card pool (about 30 cards per faction) to avoid every deck looking the same. I'd start with the simpler 2-copy rule above.

## Suggested order of work
1. ~~Forest rule and Armour fix.~~ **Done in v0.117** as Forest cover and the 1-damage minimum (see sections 2 and 3).
2. **Name/duplicate reworks.** These change the text of existing cards, so there's no new art needed.
3. **Number tweaks** (Legionnaire, Cataphract, Aegis, Tideguard, Siren Song, Excalibur, Divine Blessing). *Nereid tweaks done in v0.120; see `card_expansion_v0_120.md`.*
4. **Leader parity.**
5. **New 5–6 mana finishers.** These need new art, so they're best batched for the art pipeline. *Done in v0.120 with placeholder art (one board-breaker and one late threat per deck); see `card_expansion_v0_120.md`.*
6. Before and after each step, run bot-vs-bot matches across all faction matchups to measure the change, then confirm with human playtests. **The simulator now exists (v0.119); the baseline is below.**

## Bot-vs-bot baseline (v0.119)

### How it was measured
`sim.js` plays complete matches with the built-in Playtest Bot on both seats, using the real game rules. Open the game with `?sim` in the URL for a control panel, or run `await CornSim.run({ gamesPerMatchup: 40 })` in the console. The board isn't drawn during a run, so a match takes about half a second. The same seeds give the same games, so a before/after comparison of a card change is like for like.

The baseline is 240 games: each of the 6 pairings (including mirrors) 40 times. Each faction sits in P1 (first player) for half its games, and the four terrain presets are used equally. Games are capped at 30 rounds. It took 2¼ minutes with no bot errors.

**How a game is scored.** Only 11 of the 240 games (4.6%) ended with a Leader killed. The bots trade Units but rarely press an attack on a Leader, so almost every game reached the cap. A capped game goes to the side whose Leader took less damage. If that's equal, it goes to the side whose surviving Units have a total Attack + Health at least 10% higher. Otherwise it's a draw. So these numbers measure **who wins the board fight**, not who closes games out.

### Results

| Faction | Win rate (non-mirror) | W–L–D | Units it destroyed | Units it lost |
|---|---|---|---|---|
| Humanum | 70% | 56–20–4 | 1,052 | 766 |
| Elphin | 70% | 56–20–4 | 972 | 777 |
| Nereids | **2.5%** | 2–74–4 | 624 | 1,105 |

| Matchup (40 games each) | Result |
|---|---|
| Humanum vs Elphin | Humanum 20, Elphin 18, draws 2: even |
| Humanum vs Nereids | Humanum 36, Nereids 2, draws 2 |
| Elphin vs Nereids | Elphin 38, Nereids 0, draws 2 |

- **First-player advantage: none.** P1 won 48.4% of decided games, and the mirrors also came out even.
- **Terrain:** Humanum was strongest on balanced and forested maps (80%) and weakest on rugged (55%). Elphin was strongest on watery (80%). Nereids lost on every preset, including watery (0%), even though watery maps should favour their Waterwalk units.
- **Board at the cap:** on average Elphin had 49 Attack + Health left, Humanum 44 and Nereids 15. Nereids lose about 17 Units a game against 10 for the others.

### What this says
1. **Humanum and Elphin are balanced against each other.** That pairing is a coin flip, which is a good sign for the Forest and Armour fixes in v0.117.
2. **Nereids are far behind, at least as the bot plays them.** Their Units have the same stats per mana as the others (1.94 Attack + Health per mana, against Humanum's 2.09). Their health is lower (2.8 against 3.4), and their deck has no healing, while Humanum has Holy Light and Divine Blessing and Elphin has Verdant Mending and Grove Healer. The bot does aim Nereid spells correctly: damage, Stun, Push and Pull at enemies, Mist Veil and Cleansing Tide at its own Units. But it uses Push, Pull and Stun one at a time, with no plan, and those effects are where the deck's strength is meant to be. **Both causes are probably real.** The fair conclusion is: Nereids need either more raw value (health or healing) or a bot that plays for position before the number is trusted. The changes in the Nereids section above (Tideguard, Siren Song) are not enough on their own to close a gap this size.
3. **Games don't end.** Only 1 game in 20 reaches a Leader kill by turn 30. Part of that is the bot. But it agrees with problem 1 (no late game): there are no finishers to break a stalled board. The 5–6 mana finishers in step 5 should be measured by this number.

### Cards that stand out
The simulator compares each card's win rate when its side played it by turn 10 with its win rate when it didn't. About 20–60 games sit on each side of that comparison, so gaps under about 15 points are noise.

- **Humanum, strong when played early:** Sunlance Volley (+28 points), Eagle-Eye Arbalest (+24), Bastion Knight (+19), Null Edict (+19). These are removal and the strongest bodies.
- **Humanum, weak when played early:** Shield Bearer (−23), Rallying Standard (−13), Royal Commander (−12). A turn spent on a 1-cost body or a buff falls behind.
- **Elphin, strong when played early:** Moonbow Adept (+19), Duskleaf Ranger (+14).
- **Elphin, weak when played early:** Rootling Guard (−20), Thicket Grasp (−19), Sylvan Archer (−12), Binding Roots (−11).
- **Nereids:** they lost almost every game, so their card numbers say nothing.

The pattern matches problem 1: cheap bodies and buffs played early lose to removal and to the strongest 3–5 cost Units. That supports the guideline of fewer 1–2 cost cards.

### A rules bug found while building it (fixed in v0.119)
A repeat spell is paid for on its first cast; Divine Blessing, for example, is Heal 3 three times. If the player or bot stopped partway, the card stayed in hand and could be paid for and cast again every turn. The bot did this every game: in one test it paid for Verdant Mending 99 times but the card left the hand none of those times. A partly cast spell now goes to the Graveyard when the turn ends or another card or Unit is selected. The remaining casts are lost, and the log says so. Selecting the same card again continues it without paying again. This affects Humanum and Elphin, so the earlier test run (before the fix) overstated Elphin at 79%.
