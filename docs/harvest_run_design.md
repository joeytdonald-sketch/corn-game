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
| Elite | A harder fight: one extra enemy, a stronger Unit, a tougher Standard. Reward: 1 card of 3 from higher-cost cards, plus an Enchant. Since v0.189.0 each Elite bends one rule around its Champion (see below). |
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

### Objectives

| Objective | Win | Lose |
| --- | --- | --- |
| **Rout** (default; always the first row) | Destroy the War Standard, or have no enemy Units on the board at the end of any turn from turn 3 | Your Leader falls |
| **Hold the Heartland** (swarm) | Survive 6 of your turns (7 on Medium, 8 on Large) | Resolve reaches 0, or your Leader falls |
| **Seize** | End 2 of your turns in a row with one of your Units on the centre tile (outlined in gold; made passable). Enemies march on it | 7 / 8 / 9 turns run out |
| **Hunt** | Kill the Quarry (a top-cost enemy Unit with +3 Health) within 5 / 6 / 7 turns. It steps away from your nearest Unit at the end of every enemy turn | It escapes, or your Leader falls |
| **Escort** | Your Caravan (0 Attack, 0 Move, 8 Health +2 per act) gets next to the enemy's zone. It moves itself toward it at the end of your turns: 1 hex (2 on Large) | The Caravan dies |
| **Breach** (also Elites) | Destroy the Harvest Shrine (heals every enemy 1 each enemy turn) and the Brood Nest (a Unit crawls out each enemy turn); 6 Health +2 per act each | Your Leader falls |

Outside Rout the War Standard is cloaked and can't be harmed: only the objective counts.
Map odds after the first row: Rout 40%, Heartland, Seize 15% each, Hunt, Escort, Breach 10% each.
Elites: Rout 60%, Breach 40%.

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
| Hardened | +1 Health (Units) |
| Honed | +1 Attack (Units) |
| Swift | +1 Move (Units) |
| Kindred | When you play it, draw a card if you control another Unit of your faction |
| Rooted | Always starts in your opening hand |
| Faction Enchant (Units) | Duneborn *Sandborn*: its tile turns to Sand as it enters. Nereids *Tideborn*: its tile floods. Elphin *Rootborn*: Plains under it becomes Forest. Humanum *Shieldbearer*: +1 Shield. Sylphs *Windborne*: Flying. Daemons *Bloodpact*: +1 Attack and +1 Health, your Leader takes 1 as it enters. Dwarves *Hearthforged*: +2 Plate |

In a fight an enchanted card is a copy with the Enchant baked in (marked ✦), so every rule
treats it as the card it came from.

## 6a. Kernels and the Merchant

Kernels are the run's currency. A win pays (10 + 5 × act) Kernels: × 2 for an Elite, × 3 for a
Boss, × 2 for an Ambush. Events also give and take them.

The **Merchant** (⚖, at least one per act) sells 5 cards of your faction (35 / 50 / 70 Kernels
for cost ≤2 / 3–4 / 5+), 1 card from another faction (+15), one Enchant (75) and card
removal (50, then 25 more each time).

## 7. Events (21)

Short text choices with a trade-off. Off-faction cards reach a run only through the Trader,
the Envoy, the Deserter, the Exile's Library and the Merchant.

| Event | Choices |
| --- | --- |
| The Wandering Trader | 1 of 3 off-faction cards (cost ≤5), or walk on |
| The Old Well | Heal 4, or +1 maximum Health |
| The Scarecrow's Bargain | Remove a card; or lose 3 Health for 1 of 3 cards costing 4+; or walk on |
| The Burnt Granary | Lose 3 Health for an Enchant, or leave it |
| Ambush in the Rows | Fight a Rout with 1 extra enemy (win: card, Enchant, double Kernels), or lose 2 Health |
| The Lost Harvester | 40 Kernels, or a random card of your faction (cost ≤4) |
| A Murder of Crows | Lose 25 Kernels or 3 Health |
| The Mill of Whispers | Turn a card into a random card of your faction costing 1 more |
| Shrine of the Sun | A random card gains a random Enchant, or heal 3 |
| The Hedge Witch | 30 Kernels: heal to full |
| The Travelling Healer | 20 Kernels: heal 8; or heal 2 |
| The Foreign Envoy | A random off-faction card (cost ≤4) and 20 Kernels |
| The Deserter | A random off-faction Unit (cost ≤3), or 30 Kernels |
| The Harvest Festival | +2 maximum Health, or 50 Kernels |
| The Blighted Field | Lose 4 Health, or take a Withered Husk (a 1-cost curse card) |
| The Seed Vault | Copy a card (Enchant included, at most 2 copies) |
| Storm Front | Heal 3, or lose 3 Health for 35 Kernels |
| The Tinker's Cart | 50 Kernels: an Enchant; 25 Kernels: remove a card |
| The Old Battlefield | Dig: half the time 1 of 3 cards costing 5+, otherwise lose 4 Health |
| The Corn Maze | 1 of 3 cards; 40 Kernels; or lose 3 Health for an Enchant |
| The Exile's Library | 1 of 3 off-faction Spells (cost ≤5) |

## 8. Act bosses

New characters, not existing Leaders. The boss stands in the enemy Leader's place, at the
front of its zone, with an enemy army (a deck of 12 + 2 × act cards and 2 Units on the board).
Each has a twist and a second phase below half Health. Every run ends with the Harvest Mother:
1 act: Mother; 2 acts: Scarecrow King, Mother; 3 acts: Scarecrow King, Bell or Tyrant, Mother.

| Boss | Stats | Twist | Second phase |
| --- | --- | --- | --- |
| The Scarecrow King | 3 Attack, 18 Health, Move 1 | Every 2 turns a Strawman (1/2) rises on each Forest and Plains tile next to him (up to 3) | 3 tiles within 2 hexes of him catch fire each turn |
| The Drowned Bell | 2 Attack, 22 Health, Range 2 | Every 3 turns it floods the ring of tiles 2 hexes around it | Each turn your Units on Water or Flood take 1 |
| The Ash Tyrant | 4 Attack, 22 Health, Move 2 | At the end of his turns his tile and the tiles around him catch fire | Cinders: up to 3 of your Units take 2 at the start of his turns |
| The Harvest Mother | 3 Attack, 28 Health, Range 2 | A faction mask for 2 turns at a time: Daemon fire near your Leader, Nereid flood, Elphin healing, Humanum Shields, Sylph gale (1 to each of your Units), Duneborn Sand and a Scarab | All six masks every turn, each weaker |

## 9. Leader Oaths (instead of relics)

Beating a boss (except the last) offers 3 Oaths; pick 1. They hold for the rest of the run.

| Oath | Effect |
| --- | --- |
| Iron | +3 maximum Health (and heal 3) |
| Plenty | Start every fight with 1 extra Mana |
| the Vanguard | Your first Unit each fight enters with +1 Health |
| Mending | Heal 2 after every fight you win |
| Reach | Leader range +1 |
| the Road | Leader +1 Move |
| Might | Leader +1 Attack |
| Plunder | Half as many Kernels again from fights |
| Foresight | Draw 1 extra card at the start of every fight |

## 10. Saving, Heat and records

- The run saves in the browser after every stop, so you can close the tab and resume. A fight
  in progress restarts from its beginning after a reload.
- Abandoning a fight counts as losing it (the run ends).
- End screen: acts cleared, fights won, Kernels, final deck, Enchants, Oaths and the path.
- Records (runs, wins, best act) are kept between runs. Winning a run of 2+ acts unlocks the
  next **Heat** level (up to 3), chosen on a slider at setup:
  - Heat 1: one more enemy Unit in every fight; Hold the Heartland starts with 5 Resolve.
  - Heat 2: Camps heal 20% (not 30%); after a boss you heal a third of your wounds (not half).
  - Heat 3: bosses +4 Health, War Standards +3.

## 10a. Story slides

A new run opens on a slideshow (art, a title, a few lines of story with hints): the long
harvest, the objectives, Camps and wounds, Kernels and the Merchant, the first boss, the
Harvest Mother (runs of 2+ acts), then How to play. Each later act opens on its story and a
slide for that act's boss with a hint. Back, Skip and Next on every slide.

## 11. Build phases

1. **Playable core (this build):** setup screen with board size, run length and difficulty;
   starting draft; act map; Rout and Hold the Heartland; enemy forces and War Standard;
   Leader Health carry-over; card rewards; Camps (rest); placeholder act bosses; saving.
2. **Depth:** Seize, Hunt, Escort, Breach; Enchants; Merchant and Kernels; events, with the
   cross-faction trader.
3. **Bosses and Oaths:** the three act bosses and the Oath list.
4. **Balance and polish:** Heat, records, story slides and art (built); still to come:
   tuning from human play.

Phases 1–3 and the code part of phase 4 all ship together in v0.162.0.


## Elite rules (v0.189.0)

Each Elite bends one rule, like a Balatro boss blind. The rule is drawn with the map (from its own seed, so run codes keep the same maps), shown under the stop and in its tooltip before you pick your road, and on the fight box. Every rule is about the Champion or its warband; the player's own cards work as usual.

| Rule | What it does |
|---|---|
| ⛨ Iron Hide | The Champion takes at most 3 damage from each hit. |
| ⛉ Bodyguard | The Champion can't be attacked while another enemy Unit stands next to it. Spells still reach it. |
| ⚑ Rally | The first time the Champion drops to half Health, it falls back from your Units and calls 2 Units to its side. |
| ♥ Blood Price | Each time another enemy Unit dies, the Champion heals 2. |
| ⚔ Duel | The Champion takes double damage from your Leader, and half (rounded up) from everything else. |
| ✸ Last Stand | When the Champion falls, every other enemy Unit gains +2 Attack. |
| ➶ Swift | Every enemy Unit has +1 Move. |
| ✶ Thorns | A Unit that attacks the Champion takes 1 damage. |

## Mask Heat (v0.189.1)

Replaces Heat 0–3 and the separate Vows. Level n cracks the first n Masks in her order: Fire, Flood, Shields, Gale, Sand, Growth. The rules stack.

| Level | Mask cracked | Run-wide rule |
|---|---|---|
| 1 | Fire | One more enemy Unit in every fight; Heartland Resolve 5 |
| 2 | Flood | Camps heal 20%; after a boss heal a third of your wounds |
| 3 | Shields | Bosses +4 Health; War Standards +3 |
| 4 | Gale | Enemy Units +1 Move on their first turn of every fight |
| 5 | Sand | A Scarab rises with the enemy in every fight |
| 6 | Growth | Bosses heal 2 at the start of their turns; she is maskless |

In her fight, each cracked Mask she isn't wearing still works, weakly, every turn. When she wears all six, the cracked ones work at full strength. To unlock the next level, win a run of 2 or more acts at your top level (daily runs don't count). Score × (1 + 0.25 × level).
