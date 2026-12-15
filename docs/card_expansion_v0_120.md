# Card expansion v0.120: staying power, board-breakers and late threats

This follows the bot-vs-bot baseline in `deck_review_v0_115.md`. That baseline found three things:
- Nereids won 2.5% of games.
- No deck has a card that breaks a stalled board.
- Games almost never end with a Leader killed.

This pass adds nine new cards and changes seven existing ones. Every starter deck stays at 30 cards. Everything below is in `new-cards.js`, which loads after the card data, so the original card files are untouched.

The nine new cards use **placeholder art**: a faction-coloured picture with the emblem, the card's name and "Art to come". They need real art before release. They are listed at the end of the next section.

## What changed

### Every deck gets one board-breaker and one late threat
A **board-breaker** is a 5–6 mana spell that hits a target and **every enemy next to it**. It's the answer when the opponent has a line of Taunt and Shield Units. Splash damage isn't "targeted", so Cloak doesn't protect the Units next to the target. Each faction's version is flavoured differently:
- Humanum's is plain damage.
- Elphin's also Roots.
- Nereids' is weaker damage but Stuns and Floods.

A **late threat** is a 6-mana Unit big enough that it has to be answered.

| Faction | Board-breaker | Late threat | Situational card |
|---|---|---|---|
| Humanum | **Judgement of Dawn** (Spell, 6): deal 2 damage to target enemy and each enemy next to it. | **Lionheart Champion** (Unit, 6): 5/6, Shield, Cleave. | **Call to Arms** (Spell, 3): draw 2 cards. Refuel for the late game, when hands run dry. |
| Elphin | **Wrath of the Wildwood** (Spell, 6): deal 2 damage and Root (1) to target enemy and each enemy next to it. | **Heartwood Colossus** (Unit, 6): 5/6, Armour (1), Forestwalk. | **Grove Cleanse** (Spell, 2, existing card): Cleanse. An answer to Stun, Root and Silence. |
| Nereids | **Maelstrom** (Spell, 5): deal 1 damage and Stun (1) to target enemy and each enemy next to it, then Flood the target's tile. | **Leviathan of the Deep** (Unit, 6): 5/7, Waterwalk, Tidemend (2). | see below |

### Nereids get staying power
- **New keyword, Tidemend (X):** at the start of your turn, if this Unit is on Water or Flood, it heals X. This rewards the Flood plan.
- **Tidal Renewal** (Spell, 2, ×2): Heal (3), then Cleanse. This is the deck's first healing card.
- **Coral Warden** (Unit, 3, ×2): 2/4, Waterwalk, Tidemend (2).
- **Number changes:**
  - Tideguard Taunter 1/5 → **2/5**
  - Siren Song 3 → **2 mana**
  - Tidecaller 2/2 → **2/3**
  - Daggerfin Stalker 3/2 → **3/3**
  - Water Sprite 1/1 → **1/2**
  - Wavewalker 2/3 → **2/4**
  - Water Wraith 2/4 → **3/5**

### Cards that left the decks
Most of these did worst in the baseline when played early, or are covered by a new card.
- **Humanum:** 1 Shield Bearer, 1 Vanguard Squire, 1 Divine Blessing (6 mana; Holy Light covers healing).
- **Elphin:** Rootling Guard, Thicket Grasp (a copy of Binding Roots), 1 Thorn Scout.
- **Nereids:** Reef Scout, Shoal Skirmisher, 1 Water Sprite, Echoing Wave (a weaker Crashing Surge), Cleansing Tide (replaced by Tidal Renewal), Siren of Silence (a 1/3 for 3 whose name promises a Silence it doesn't have).

### Bot changes
The Playtest Bot now aims a board-breaker at the biggest group of enemies. It holds the spell until at least two enemies stand next to each other.

### New cards that need art
Lionheart Champion, Judgement of Dawn, Call to Arms, Heartwood Colossus, Wrath of the Wildwood, Leviathan of the Deep, Maelstrom, Coral Warden, Tidal Renewal.

## Results: same 240 games, same seeds

| Faction | Before (v0.119) | After (v0.120) |
|---|---|---|
| Humanum | 70% | 50% |
| Elphin | 70% | 58.8% |
| Nereids | **2.5%** | **25%** |

| Matchup (40 games) | Before | After |
|---|---|---|
| Humanum vs Elphin | 20–18 | 16–20, 4 draws |
| Humanum vs Nereids | 36–2 | 24–11, 5 draws |
| Elphin vs Nereids | 38–0 | 27–9, 4 draws |

- Nereids went from losing every game to winning a quarter of them. They now win 35% on watery maps and 30% on rugged ones, so the Water plan finally does something.
- Going first is still fair: P1 won 51.2% of decided games.
- **Games still don't end.** Only 5.4% end in a Leader kill, against 4.6% before. The new cards win board fights, but the bot still doesn't press a Leader. This is now clearly a bot problem: the decks have the tools to break a board, but the bot doesn't use them to close.

### What the testing caught
The first late threat for Elphin was the **Elder Moonbow**: 4/5, Ranged (4), Poison (1). It flipped Elphin vs Humanum from even to **34–4**. Testing variants showed the range was the problem:

| Version | Elphin vs Humanum |
|---|---|
| 4/5 Ranged (4) Poison | Humanum 4, Elphin 34 |
| 3/5 Ranged (4) Poison | Humanum 4, Elphin 34 |
| 4/5 Ranged (4), no Poison | Humanum 4, Elphin 34 |
| 4/5 Ranged (3) Poison | Humanum 10, Elphin 27 |
| 3/5 Ranged (3) Poison | Humanum 15, Elphin 24 |
| **5/6 melee, Armour (1), Forestwalk** (kept, as Heartwood Colossus) | **Humanum 16, Elphin 20** |

**Lesson for future cards:** Ranged (4) on a big body is too strong in this game. Nothing can reach it, and only Humanum's Eagle-Eye Arbalest matches its range. Keep Ranged (4) to small, fragile Units.

### How far to trust this
The bot plays Nereids worse than a person would. It uses Push, Pull and Stun one at a time with no plan. The last Nereid health increases moved their win rate by only 2–5 points, which is within noise. So I stopped tuning numbers there. The rest of the gap should be closed with human playtests, or after the bot learns to set up a Pull and then an attack. Human playtests should confirm all of this anyway.

## Future card pool (not in any deck yet)

These are ready to add later, as rotation cards or for a deck builder with more than 30 cards per faction. Each one sticks to its faction's theme. Cards marked **(new rule)** need engine work first: on-play triggers, death triggers or auras. The others use effects the game already has.

### Humanum: discipline, shields, formations, healing
| Card | Cost | Type | Text | Role |
|---|---|---|---|---|
| Phalanx Captain | 3 | Unit 2/4 | Shield. Allied Units next to this one gain Shield. **(new rule: adjacency aura)** | Rewards formations |
| Siege Ballista | 5 | Unit 4/3 | Ranged (3). Move 1. Can't attack Units next to it. | Slow, fragile back-line threat |
| Shieldwall Order | 3 | Spell | Allied Units next to the target gain Shield until your next turn. **(new rule: area buff)** | Answers board-breakers |
| Sanctuary | 4 | Spell | Heal (2) the target and each ally next to it. **(small rule change: the area effect hits only enemies today)** | Area heal |
| Banner of the Realm | 4 | Artifact | Equipped Unit gains Aura: allied Units +1 Attack. **(new rule: Attack aura on artifacts)** | Late-game push |
| High Inquisitor | 4 | Unit 3/4 | When played, Silence (1) an enemy within 2. **(new rule: on-play)** | Answer to keyword-heavy Units |

### Elphin: forest, range, poison, roots
| Card | Cost | Type | Text | Role |
|---|---|---|---|---|
| Elder Moonbow | 6 | Unit 3/5 | Ranged (3). Poison (1). Forestwalk. | Kept only at Ranged (3): see the test table above |
| Spore Cloud | 4 | Spell | Poison (1) the target and each enemy next to it. | A slow board-breaker |
| Dryad Lifebinder | 3 | Unit 1/4 | Ranged (2). At the start of your turn, heal 1 an ally next to it. **(new rule)** | Steady sustain |
| Hunter's Mark | 1 | Spell | The target takes +1 damage from attacks until end of turn. **(new rule)** | Cheap focus fire |
| Treesinger | 2 | Unit 2/2 | Forestwalk. Expend: turn a Plains tile next to it into Forest. **(new rule: terrain change)** | Makes Forest cover |
| The Last Grove | 7 | Spell | Heal (3) every ally in Forest and Root every enemy in Forest. **(new rule: board-wide)** | The Forest finisher |

### Nereids: water, flood, cloak, positional control
| Card | Cost | Type | Text | Role |
|---|---|---|---|---|
| Undertow | 3 | Spell | Pull (2), then Stun (1). | The Pull-and-lock combination in one card, so it works even when the bot plays it |
| Kraken Spawn | 2 | Unit 2/2 | Waterwalk. Last Wish: Flood. | More Flood for Tidemend |
| Tidebreaker Hydra | 5 | Unit 4/6 | Waterwalk. Tidemend (1). Reactive. | A second big body |
| Riptide Gate | 4 | Spell | Swap the positions of two Units within 3. **(new rule)** | High-skill repositioning |
| Abyssal Call | 6 | Spell | Pull every enemy within 2 of the target one tile toward it. **(new rule: area Pull)** | Sets up Maelstrom |
| Pearl Chorus | 3 | Spell | Heal (2) each ally on Water or Flood. **(new rule: board-wide)** | Rewards the Flood plan |

## The fourth deck: Daemons

> **Superseded by `daemons_v0_121.md`.** The faction was redesigned around flame (Flame tiles, Flameborn, Last Wish), and a draft deck is now in the game. The sketch below is the earlier idea, kept for reference.

**Recommendation: Daemons.** The game already has them in its faction data (`data/factions.js`): emblem ♦, colour `#d96855`, theme "sacrifice, death, snowballing attack". The game also already draws their emblem. Three reasons put them ahead of any other option:

1. **They fill the missing archetype.** All three current decks are midrange: Taunt walls, healing, control. That's why boards stall. Daemons should be the fast, aggressive deck that punishes slow play and kills Leaders. That is exactly what the simulator says the game lacks. A 4-player table with one aggressive seat also forces the others to respond, instead of all four turtling.
2. **They own the one terrain no one uses.** Forest is Elphin's, and Water and Flood are Nereids'. Humanum suits open Plains. **Mountains belong to no faction.** Give Daemons mountain affinity, such as a keyword like *Ashwalk* (treat Mountains as passable, or gain +1 Attack on Mountains). That gives rugged maps a purpose and a home faction.
3. **Their mechanics are new rather than copied.** Sacrifice, death triggers and Units that grow stronger as things die don't overlap with Shield, Poison or Push and Pull. The engine already has a death trigger (Water Sprite's Last Wish) and a kill trigger (Paladin's Slayer). Both can be extended.

The alternatives were weaker:
- **Dwarves, or a mountain faction:** they'd also claim Mountains, but play like Humanum with more Armour, which is another midrange deck.
- **Neutral, or prototypes:** these are a tool box, not a faction with an identity.

### Sketch of a Daemon starter deck
**Leader: Vharak, the Ember Tyrant.** Passive: whenever an allied Unit dies, Vharak gains +1 Attack until end of turn. This makes sacrifice turns into Leader-kill turns.

| Card | Cost | Type | Text |
|---|---|---|---|
| Imp Swarm | 1 | Unit 2/1 | Last Wish: deal 1 damage to an enemy next to it. **(new rule: death trigger)** |
| Cinder Fiend | 2 | Unit 3/2 | Ashwalk. |
| Bloodbound Cultist | 2 | Unit 1/3 | Expend: destroy this Unit; your Leader heals 3. **(new rule: sacrifice)** |
| Hellhound | 3 | Unit 3/3 | Move 3. Slayer: +1 Attack (permanent). **(new rule)** |
| Pit Warden | 3 | Unit 2/5 | Taunt. When an ally next to it dies, gain +1 Attack. **(new rule)** |
| Soul Harvest | 2 | Spell | Destroy an allied Unit; draw 2 cards. **(new rule: sacrifice)** |
| Brimstone Bolt | 2 | Spell | Deal 3 damage to a Unit and 1 to your own Leader. **(new rule: self-damage)** |
| Infernal Pact | 3 | Spell | Gain 3 Mana; your Leader takes 2 damage. **(new rule: self-damage)** |
| Ashfall | 5 | Spell | Deal 2 damage to the target and each Unit next to it, **allies included**. The Daemon board-breaker, with a cost. **(small rule change)** |
| Abyssal Behemoth | 6 | Unit 6/5 | Ashwalk. Costs 1 less for each allied Unit that died this game (minimum 3). **(new rule)** The late threat. |

Several of these need **new rules**: death triggers, sacrifice, growth when things die, and cost reduction. So Daemons are a bigger engine job than the cards in this pass. A sensible order would be:
1. Build sacrifice and death triggers, since several Daemon cards need them.
2. Write the 20 to 22 Daemon cards and the Leader.
3. Run the simulator at 2 and 4 players.
4. Commission art.
