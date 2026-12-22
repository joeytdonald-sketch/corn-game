# Harvest Run: roguelike mode design (v0.162)

A single-player run against the bot. You lead one Leader through a branching map of short
fights, grow a small deck as you go, and keep your Leader's wounds from fight to fight.
Approved by the user on 2026-12-22. Our own names and content throughout: the run structure
is a common genre pattern, nothing is copied from another game.

## 1. Run setup

| Setting | Choices | Default |
| --- | --- | --- |
| Faction and Leader | any of the 12 Leaders | last used |
| Board size (slider) | Small (radius 3), Medium (radius 4), Large (radius 5, the normal board) | Medium |
| Run length (slider) | 1, 2 or 3 acts | 2 |
| Fights per act (slider) | 4 to 6 | 5 |
| Difficulty | Easy, Normal, Hard (the existing bot levels) | Normal |

Rough length: one fight is 6 to 10 turns for a human, about 4 to 8 minutes. A 2-act run with
5 fights per act is about 45 minutes; 1 act of 4 is about 20; 3 acts of 6 about 75.

Board size changes only the main board: player zones move in with the edge, Mana Wells sit
one hex in from the left and right edges, and the camera zooms to fit. In a run the Heartland
(for Leader's Presence and for Hold the Heartland) is the centre tile and its ring: 7 tiles.

## 2. Starting deck

- 12 picks, each 1 card of 3, from your Leader's own deck (so every offer suits the Leader).
- The first 6 picks only offer cards costing 3 or less, so the deck can always start.
- No more than 2 copies of a card. Tokens and Saga cards are never offered.

## 3. The map

Each act is a column of rows. Each row has 2 or 3 stops; every stop links to 1 or 2 stops in
the next row, so you choose your path. The last rows of every act are always a Camp and then
the act's Boss. Stops show their type and, for fights, their objective, before you choose.

| Stop | What happens |
| --- | --- |
| Fight | A normal fight (see objectives). Reward: 1 card of 3, or skip. Kernels. |
| Elite | A harder fight: one extra enemy, a stronger Unit, a tougher Standard. Reward: 1 card of 3 from higher-cost cards, plus an Enchant. |
| Camp | Rest (heal 30% of your Leader's maximum Health) or Enchant one card. |
| Event | A short text choice with a trade-off (section 7). |
| Merchant | Spend Kernels: buy cards, buy an Enchant, or remove a card. |
| Boss | The act's boss fight (section 8). |

Kernels are the run's currency (earned from fights: 10 + 5 per act, elites double).

## 4. Fights

### Leader Health carries over
Your Leader starts each fight with the Health it ended the last one with. Run over when it
falls. After a boss your Leader heals half of its missing Health.

### Enemy forces, not mirror Leaders
The enemy (the bot, at the chosen difficulty) has no Leader. In its Leader's place stands a
**War Standard**: 0 Attack, 0 Move, Health 5 + 2 per act (elites +3). Destroying the Standard
wins any Rout fight. The enemy has:
- 2 Units already on its half of the board, plus 1 per act after the first (elites +1, one of
  them a top-cost Unit);
- a small deck: 10 cards, +2 per act, all from one other faction, cost at most 3 + act.

Enemy faction varies from fight to fight, so you meet everyone over a run.

### Objectives (phase 1: Rout and Hold the Heartland)

| Objective | Win | Lose |
| --- | --- | --- |
| **Rout** (default) | Destroy the War Standard, or have no enemy Units on the board at the end of any turn from turn 3 | Your Leader falls |
| **Hold the Heartland** (swarm) | Survive 6 of your turns (7 on Medium, 8 on Large) | Resolve reaches 0, or your Leader falls |
| Seize (phase 2) | Hold the marked centre tile with a Unit for 2 of your turns in a row | Turn limit runs out |
| Hunt (phase 2) | Kill the fleeing target within 5 turns | It escapes, or your Leader falls |
| Escort (phase 2) | The Caravan (0 Attack, 8 Health) reaches the far edge | It dies |
| Breach (phase 2) | Destroy the enemy Shrine and Nest | Your Leader falls |

**Hold the Heartland** is fought over the centre tile and the ring around it (7 tiles, small
enough to block with your own Units). It starts with 6 Resolve. At the start of every enemy turn a wave enters on the
enemy's zone and back row: 2 Units, then 1, then 2, and so on, plus 1 per act after the first.
No enemies start on the board and the enemy deck is smaller here (4 cards). At the end of each enemy turn the enemy marches: every enemy Unit that
didn't attack steps 1 hex toward the centre. Then every enemy Unit standing in the Heartland
costs 1 Resolve. The Standard is cloaked here (it can't be attacked): only surviving counts.

Factions play it differently on purpose: Humanum Taunt lines, Sylph Push, Duneborn Sand
slowing Sandbound attackers, Nereid Flood, Elphin roots, Daemon fire.

## 5. Rewards

- After every fight: pick 1 card of 3 from your faction (elites: weighted to cost 4+), or skip.
- Elites and some events also give an Enchant.
- A boss gives a Leader Oath (section 9).

## 6. Enchants (card upgrades)

Camps, elites, events and the Merchant let you put one Enchant on one card. It lasts the whole
run. A card carries at most one Enchant, shown as a gold mark on the card.

| Enchant | Effect |
| --- | --- |
| Lighter | Costs 1 less Mana (never below 0) |
| Echo | The first time you play it each fight, a copy returns to your hand |
| Hardened | +1 Health (Units; Artifacts give +1 more Health) |
| Honed | +1 Attack (Units; Artifacts give +1 more Attack) |
| Swift | Units +1 Move; Spells +1 Range |
| Kindred | When you play it, draw a card if you control another Unit of your faction |
| Rooted | Always starts in your opening hand |
| Faction Enchant | One per faction: Duneborn turns its tile to Sand when played; Daemons set a fire where it dies; Nereids Flood its tile when played; Elphin grow Forest under it; Humanum +1 Shield; Sylphs gain Flying for its first turn |

## 7. Events (about 20, phase 2)

Short text choices with a trade-off, for example:
- **The Wandering Trader** (cross-faction draft): pick 1 of 3 cards from another faction.
  The only way off-faction cards enter a run, so it stays occasional.
- **Burnt Granary**: lose 3 Health, gain an Enchant.
- **The Scarecrow's Bargain**: remove a card from your deck, or take 40 Kernels and a curse
  card (a 0-cost card that does nothing).
- **Ambush in the Rows**: start a fight now with an extra enemy Unit for a double reward.
- **Old Well**: heal 5, or Enchant a random card.

## 8. Act bosses (phase 3)

New characters, not existing Leaders. Each has a twist and a second phase at half Health.
Until they are built, each act ends with a fight against a real enemy Leader of another
faction and a trimmed Leader deck.

| Act | Boss | Twist | Second phase |
| --- | --- | --- | --- |
| 1 | The Scarecrow King | Every 2 turns a Strawman (1/2) rises on each Forest and Plains tile next to him | Sets the field alight; fire spreads one tile a turn |
| 2 | The Drowned Bell or The Ash Tyrant | Floods a ring of tiles every 3 turns / leaves fire wherever he moves | Gains a Saga-sized area spell |
| 3 | The Harvest Mother | Wears faction masks in turn: 2 turns Daemon fire, then Nereid flood, Elphin growth, and so on | Uses all six masks at once at reduced strength |

## 9. Leader Oaths (instead of relics)

Beating a boss offers 3 Oaths; pick 1. They upgrade your Leader for the rest of the run, so a
run has at most 3. Examples: +2 maximum Health; Leader ability range +1; start each fight with
1 extra Mana; your first Unit each fight enters with +1 Health; heal 2 after every fight.

## 10. Saving and the end of a run

- The run saves in the browser after every stop, so you can close the tab and resume.
- Abandoning a fight counts as losing it (the run ends).
- End screen: acts cleared, fights won, final deck, Enchants and Oaths.
- Between runs (phase 4): a light unlock track (harder modes, starting card choices).

## 11. Build phases

1. **Playable core (this build):** setup screen with board size, run length and difficulty;
   starting draft; act map; Rout and Hold the Heartland; enemy forces and War Standard;
   Leader Health carry-over; card rewards; Camps (rest); placeholder act bosses; saving.
2. **Depth:** Seize, Hunt, Escort, Breach; Enchants; Merchant and Kernels; events, with the
   cross-faction trader.
3. **Bosses and Oaths:** the three act bosses and the Oath list.
4. **Balance and polish:** tuning with the simulator, unlocks, art for bosses, events and the map.
