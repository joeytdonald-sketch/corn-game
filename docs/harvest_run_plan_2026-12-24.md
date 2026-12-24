# Harvest Run: the next big pass (plan, 24 Dec 2026)

What the user approved on 24 Dec, and how each piece fits a board game with a build-up. None of this is built yet.

Ruled out: enemy-intent previews (visual clutter, slows play, too much information); weather on the map (an event instead); veteran Units.

## Design rule for every boss: let the board build first

A Corn Game fight spends 2 or 3 turns deploying before the armies meet. A boss rule that bites on turn 1 punishes nothing the player did. So each boss's rule:
- starts small and grows, or triggers on a threshold (Health lost, cards played, turn 4+);
- belongs to that boss alone, with its own hazard on the board;
- reads in one line on the boss's card and in the banner, with no per-Unit forecasts.

## 1. Boss reworks (highest impact)

| Boss | Idea borrowed from | New rule |
|---|---|---|
| Scarecrow King | Inscryption (the board itself changes) | **The field grows.** From turn 3, a ring of tall corn rises each turn (blocks line of sight and ranged attacks, costs 2 AP). Fire burns it away. His questions (section 3) choose which way the field grows. |
| Drowned Bell | Monster Train (left alone, it grows) | **The tide rises.** Each turn nobody damages the Bell, the water climbs one ring nearer the centre and the Bell heals 1. Hitting it holds the tide back. |
| Ash Tyrant | Darkest Dungeon (boss takes a hero) | **The Tyrant takes your Leader.** Below half Health he drags your Leader into a cage of fire on his side of the board. The caged Leader can't act and takes 1 damage each turn until a Unit of yours breaks the cage (attack it: 6 Health). You fight against the clock. |
| Harvest Mother | already reworked (v0.187.4) | Six Masks in order, Growth last, all six only after you have seen each. |

Hazards unique to each boss: Scarecrow's corn walls, the Bell's rising water, the Tyrant's fire cage and cinders, the Mother's Masks.

Also from Slay the Spire 2: the Knowledge Demon makes you pick between two debuffs every cycle (that is the root of the Scarecrow's questions); Test Subject revives with new mechanics each death (a possible later Elite).

## 2. Patron quests (approved)

One quest per act from your faction's patron, shown at the top right of the board in every fight with its progress. Completing one strengthens that act's blessing.

| Faction | Quest |
|---|---|
| Humanum | Win a fight with 3 Units next to your Leader |
| Nereids | End a fight with 6+ Water or Flood tiles |
| Elphin | Win a fight with 3 Units standing in Forest |
| Daemons | Burn 3 enemy Units with fire this act |
| Sylphs | Make 4 kills with Flying Units this act |
| Duneborn | Turn 8 tiles to Sand in one fight |

## 3. Recurring characters, travel encounters and the boss who asks questions (approved)

- **Recognisable faces.** A small cast with painted Midjourney portraits (one main portrait, two moods each), the same face every time: the Hedge Witch, the Tinker, a Rival Captain who returns each act, and the Scarecrow King himself.
- **Travel encounters.** Sometimes, walking between stops, something happens on the road (a wounded scout, a rival blocking the way, a peddler with one thing cheap). They remember earlier choices.
- **The Scarecrow King asks.** In his act he appears 2 or 3 times on the road (a short video loop of him under a lantern) and asks a question, for example "What do you fear more: fire or the dark?" Each answer sets one thing in his fight: which way the corn grows, whether his Strawmen burn or hide, which side he starts on. At the fight he says what you told him. The Wildermyth / Hades idea: characters who remember you.
- **Weather** becomes one of these events ("A storm rolls in: the next fight is Flooded. Take 15 Kernels for the trouble.").
- Art plan: portraits first (relax mode), videos only for the boss question scenes and boss intros. Be reasonable with video jobs; fast hours are out until 15 Jan.

## 4. The spreading blight (approved)

Each step you take on the map, a stop or two ahead turns blighted, spreading from the boss end toward you. A blighted fight is harder (one more enemy, a hazard) and pays more Kernels or a better card. You choose whether to race through clean stops or take on the blight.

## 5. Harvest Vows (approved, lower priority)

Named difficulty rules picked at the start for a higher score, like Hades's Pact of Punishment: "The Mother is watching" (she starts with Growth), "Lean harvest" (Camps heal less), "Restless dead" (Strawmen in every act).

## Other games to borrow from

- **Fights in Tight Spaces:** grid positions plus cards; knocking enemies into hazards. Push effects into corn walls, water and fire would make the boss hazards something players can use.
- **Gloomhaven / Frosthaven:** scenario-only rules and secret battle goals (the patron quests are our version). Legacy stickers: a boss you beat leaves a mark on the next run's map.
- **Wildermyth:** characters get visibly changed by the story (scars, titles); the Rival Captain could carry the wound you gave him.
- **Loop Hero:** the player shapes the road. A camp you build or a field you burn changes later stops.
- **Balatro:** boss blinds that bend one rule ("Spells cost +1"); good for Elite fights.
- **Into the Breach:** environment hazards that hurt both sides (without its intent previews).
- **Hades:** recurring NPC relationships across runs, and the Pact of Punishment (our Vows).
- **Across the Obelisk:** co-op party roguelike with a town between acts; ideas for co-op Harvest Run.
- **Shotgun King:** a chess roguelike where the enemy's rules change each floor; board-game DNA close to ours.

## Suggested order

1. Boss reworks (Scarecrow, Bell, Tyrant) with their hazards.
2. Patron quests with the top-right panel.
3. Cast portraits, travel encounters, then the Scarecrow's questions (needs art).
4. Blight.
5. Vows.

## Update (24 Dec, later): user direction

- **Bosses start in the middle** as a force of nature, not an army. To keep the build-up: the boss stands rooted (dormant) for its first 2 turns, or until it is hit.
- **A neutral Harvest boss deck:** a shared core of Harvest cards (Strawmen, crows, blight, corn walls) plus 3–4 signature cards per boss. These could later become neutral reward cards. Each card list comes to the user for approval first. The Mother keeps her all-faction deck: the cards follow the Mask she wears.
- **Elites already exist** (☠ on the map: a champion with +2 Health; the reward is an Enchant). Each Elite gets one Balatro-style bent rule.
- **Mask Heat (replaces Heat 0–3 and the separate Vows):** 7 levels. Level 0 is the base run; each win at the top level cracks one more of the Mother's Masks, and each crack is a level. A cracked Mask stops limiting her, so that Mask's power comes back unbound in her fight, with one run-wide rule. At level 6 she is maskless: the reveal is that the Masks were seals the six factions put on her, not her faces. Her face stays hidden unless the user decides otherwise.

New order: boss foundation (centre start, dormant opening, neutral deck), boss reworks, Elite rules, Mask Heat, patron quests, cast and encounters with art, blight.

## Boss moods (user idea, 24 Dec)

Every boss has a mood: one word and an icon on its banner and card, changed by a trigger, announced with a short banner. It is a rule, not a forecast: the card says "Flees when hit for 6+ in one turn", and players plan around it.
- Every boss starts **Dormant** (rooted 2 turns, or until hit): the build-up.
- **Scarecrow King:** Watchful → **Fleeing** when hit for 6+ in one turn: he sinks into the corn, moves up to 5 AP to the corn far from your Units, and is Cloaked one turn. Players surround him, cut off his corn or burn it. This reuses the Hunt objective's fleeing code.
- **Drowned Bell:** can't run. **Silent** (nobody hit it this turn): the tide rises. **Ringing** (hit for 5+): Units next to it are Stunned.
- **Ash Tyrant:** Proud (advances) → **Gloating** after he kills a Unit (stops, loses his AP: your opening) → **Enraged** below half (cages your Leader).
- **Harvest Mother:** her Masks are her mood.
- Elites can use the same system, for example a champion that flees to call reinforcements.

## Draft for approval: the neutral Harvest cards (not built)

The blight is the heart of the corn story, so the Harvest cards are the blight's cards: corn, crows, straw and rot. Bosses use them; a few could later become rare rewards. Numbers are a first guess for the user to change.

**Shared Harvest core (every boss draws from it)**

| Card | Type | Cost | Stats | Text |
|---|---|---|---|---|
| Strawman | Unit | 1 | 1/2, Move 1 | (exists) Raised by the Scarecrow King. |
| Crow Flock | Unit | 2 | 1/2, Move 3, Flying | When it attacks, the target loses 1 Mana next turn (crows steal seed). |
| Blighted Husk | Unit | 2 | 2/3, Move 1 | When it dies, its tile becomes Blight for 2 turns (Units ending a turn there take 1). |
| Rows of Corn | Spell | 1 | — | Raise tall corn on 3 tiles in a line: blocks ranged attacks across it, costs 2 AP to enter; burns away in fire. |
| Creeping Blight | Spell | 2 | — | 2 tiles next to Blight or corn become Blight. |
| Harvest Moon | Spell | 3 | — | Harvest Units heal 2; Strawmen gain +1 Attack this turn. |
| Scythe Wind | Spell | 3 | — | 2 damage to each Unit in a line of 3; corn on those tiles is cut down. |
| Rotting Granary | Artifact | 2 | — | At the start of its turn, a Strawman rises next to it. Destroyed by fire. |

**Signature cards**

| Boss | Card | Type | Cost | Text |
|---|---|---|---|---|
| Scarecrow King | Lantern of the Field | Artifact | 2 | While it stands, he can flee to any corn tile within 7 hexes, not 5. |
| Scarecrow King | Straw Double | Spell | 2 | A Strawman swaps places with him (he hides among them). |
| Scarecrow King | The Long Rows | Spell | 3 | Corn rises in a ring 2 hexes around him. |
| Drowned Bell | Undertow | Spell | 2 | Pull an enemy Unit 2 hexes toward the nearest Water. |
| Drowned Bell | Drowned Choir | Unit | 3 | 2/4, Waterwalk. While on Water, the Bell takes 1 less damage. |
| Drowned Bell | Bell Rope | Artifact | 2 | The tide rises one extra ring when the Bell is Silent. |
| Ash Tyrant | Ember Herald | Unit | 2 | 2/2. When it dies, its tile catches fire. |
| Ash Tyrant | Chain of Cinders | Spell | 3 | Mark an enemy Unit: next time the Tyrant kills, the marked Unit takes 2. |
| Ash Tyrant | Crown of Ash | Artifact | 3 | While he is Gloating, he takes 1 less damage. |

**The Harvest Mother:** no core of her own. Each Mask draws from that faction's cards (Fire: Daemon cards; Flood: Nereid cards and so on), so she plays every faction as the story says.
