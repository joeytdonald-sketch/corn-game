# Daemons: draft starter deck (v0.121)

Daemons are the fourth faction, built around **flame**:
- They set the board on fire.
- Their **Flameborn** Units heal standing in it.
- Their **Last Wish** Units are meant to die, sometimes by their own hand, to blow up whatever is next to them.

Everything is in `daemons.js`. The cards, Leader and deck are a draft with placeholder art (a red ♦ with the card's name).

You can pick Daemons for any seat in the setup screen. The fourth seat of a 4-player game now defaults to them.

## New rules

**Flame tiles.** Any tile except Water, Flood and Mountain can be set aflame. It shows as a glowing red-orange tile with a flame in the middle.
- At the start of a player's turn, each of their Units on a Flame tile **takes 2 damage**. **Flameborn** Units **heal 1** instead.
- **A flame never hurts the Units of the player who lit it.** Without this rule, a third of all flame damage landed on the Daemons' own Units.
- Flames **burn out after 2 rounds**. The outline turns dashed in the final round.
- **Flood puts a flame out.** Nereids can put fires out, and Water and Mountains don't burn, so watery and rugged maps are the Daemons' bad maps.

**Where flames come from:**
- **Brimstone Throne** (Azhkar, the Daemon Leader): at the start of your turn, set a tile within 2 of Azhkar aflame. It prefers a tile with an enemy on it, never Azhkar's own tile, and otherwise picks a tile toward the enemy. This keeps flames appearing even on turns with no fire cards.
- **Ignite:** when this Unit deals combat damage, the damaged Unit's tile catches fire.
- **Last Wish:** some Units set their tile, or their tile and every tile around it, aflame when they die.
- **Spells:** Scorched Earth, Hellfire Bolt and Rain of Cinders.

**Last Wish** triggers however the Unit dies: in combat, from a spell, or **sacrificed with Immolate**. One explosion can kill another Last Wish Unit and set it off too.

## The Leader
**Azhkar, the Ember Tyrant**: 3 Attack, 11 Health, Move 2. Flameborn. Brimstone Throne.

He has 1 more Attack and 1 less Health than Darius and Thalassa, which fits an aggressive faction.

## The deck (30 cards)

| # | Card | Cost | Type | Stats | Text |
|---|---|---|---|---|---|
| 3 | Cinder Imp | 1 | Unit | 1/2 | Last Wish: deal 1 damage to each enemy next to it and set its tile aflame. |
| 2 | Ember Whelp | 1 | Unit | 2/2 | Ignite. |
| 2 | Immolate | 1 | Spell | — | Destroy target allied Unit (sets off its Last Wish). Set its tile and each tile next to it aflame. Draw 1 card. (Flames since v0.197.) |
| 3 | Ashborn Thrall | 2 | Unit | 2/4 | Flameborn. |
| 2 | Pyre Zealot | 2 | Unit | 2/3 | Last Wish: set its tile and every tile next to it aflame. |
| 2 | Scorched Earth | 2 | Spell | — | Range 3. Set target tile and every tile next to it aflame. |
| 3 | Hellfire Bolt | 2 | Spell | — | Set the target's tile aflame, then deal 2 damage. |
| 3 | Hellhound | 3 | Unit | 3/4, Move 3 | Ignite. |
| 2 | Brimstone Brute | 3 | Unit | 2/5 | Taunt. Flameborn. |
| 2 | Flame Warlock | 3 | Unit | 2/4 | Ranged (2). Ignite. |
| 2 | Infernal Martyr | 4 | Unit | 3/4 | Last Wish: deal 2 damage to each enemy next to it, and set its tile and every tile next to it aflame. |
| 2 | Molten Warden | 5 | Unit | 4/6 | Armour (1). Flameborn. |
| 1 | Rain of Cinders | 5 | Spell | — | Deal 2 damage to target enemy and each enemy next to it, and set their tiles aflame. **The board-breaker.** |
| 1 | Abyssal Pyrelord | 6 | Unit | 5/7 | Flameborn. Ignite. **The late threat.** |

Curve: 7 cards at 1 mana, 10 at 2, 7 at 3, 2 at 4, 3 at 5 and 1 at 6.

## How the bot plays them
- **Immolate:** played only when an allied Last Wish Unit is standing next to enemies. It sacrifices the one that will do the most damage.
- **Scorched Earth:** aimed where it catches the most enemies, avoiding its own non-Flameborn Units. It's held until it would catch at least two enemies.
- **Attacks:** Last Wish and Ignite Units will attack even when they'll die doing it. That trade is their job, and the bot's usual rule refuses it.
- **Movement:** every faction's bot now avoids walking onto a flame that would hurt it, as a person would. It doesn't yet step *off* a burning tile it is already on.

## Playtests (bot vs bot, 30-round cap)

### How the draft was tuned
Each row is a separate simulator run with one more change. Daemon win rates are against Humanum and Elphin unless noted.

| Step | Daemon win rate |
|---|---|
| First draft: flames do 1 damage and hurt everyone; cheap Units at 1 Health (all factions, 40 games per pairing) | 18% |
| Own flames don't hurt you; Last Wish Units allowed to trade; Pyre Zealot 2/2 → 2/3 | 26% |
| +1 Health on Cinder Imp, Ember Whelp, Ashborn Thrall, Hellhound and Flame Warlock | 32.5% |
| Flames do 2 damage, *before* bots learned to avoid fire | 52.5% (inflated: the bots stood in it) |
| Bots avoid fire; flames do 1 damage | 27.5% |
| **Bots avoid fire; flames do 2 damage (kept)** | **37.5%** |

Flames lasting 3 rounds instead of 2 didn't help (30%), so 2 rounds stays.

### Final run: 400 games, every pairing including mirrors, 40 games each

| Faction | Win rate (non-mirror) | Leader kills |
|---|---|---|
| Elphin | 56.7% | 1 |
| Humanum | 49.2% | 4 |
| **Daemons** | **44.2%** | **15** |
| Nereids | 31.7% | 2 |

| Daemon matchup | Result (40 games) |
|---|---|
| vs Humanum | Humanum 19, Daemons 18, 3 draws |
| vs Elphin | Elphin 21, Daemons 16, 3 draws |
| vs Nereids | Daemons 19, Nereids 18, 3 draws |

- **Every Daemon matchup is close.** No first-player advantage: P1 won 50% of decided games.
- **Daemons are the aggressive faction, as intended.** They made 15 of the 33 Leader kills in the run, more than the other three factions put together, and the overall Leader-kill rate rose from about 5% to 8.3%.
- **Terrain matters a lot:** Daemons win 63% on balanced maps and 70% on forested ones, but 20–23% on watery and rugged maps, where little can burn. That's a clear identity, but it may be too swingy. If human playtests agree, one fix would be letting Flame burn on Water as steam for 1 damage.
- **Cards to watch:**
  - Immolate did very well when played (+28 points), but it was played early in only 11 games, so that's a small sample.
  - Infernal Martyr (+16) and Brimstone Brute (+16) are the deck's best cards.
  - Scorched Earth (−16) and Molten Warden (−12) did worst. Scorched Earth may be better in human hands, since the bot aims it at Units that then walk out of the fire.

### A 4-player check
A 10-round, 4-bot game (Humanum, Nereids, Elphin, Daemons) ran without errors. Flames, Last Wish and the board overlay all worked with four seats.

## Still to do
1. **Art:** the Leader and 14 cards.
2. **Bot:** step off burning tiles, and set up Last Wish Units next to enemies on purpose.
3. **Human playtests**, especially on watery and rugged maps.
4. **Online play:** the cards are ordinary game data, so they should sync like any other faction, but nobody has played a two-tab online game with Daemons yet.
