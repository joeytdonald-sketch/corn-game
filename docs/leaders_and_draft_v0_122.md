# v0.122: Leaders, draft mode and the draft card pool

## What's new
- **16 Leaders**: four per faction, one per archetype. The 12 new ones are in `leaders.js`. Each power hooks one rule, so people and the bot both use it with no extra planning.
- **Draft mode** (`draft.js`): choose "Draft a deck" in a seat's Deck list.
  - You pick a Leader (1 of 3 of your faction's four).
  - You get a fixed core of 10 cheap cards, then make 20 picks, each 1 of 3. Keys 1–3 pick.
  - One card in each offer comes from your Leader's archetype (marked ★).
  - Offers lean toward the mana costs your deck is short of. No card more than twice.
  - Seeded from the match seed and seat. Bot seats draft by themselves.
  - Drafting isn't available in online rooms yet.
- **Draft card pool** (`card-pool.js`): 76 new cards with placeholder art, all using existing rules.
  - Draft pools: Humanum 41, Nereids 45, Elphin 40, Daemons 36.
  - The starter decks are unchanged.
- **Simulator** (`sim.js`):
  - `leaders: {Faction: id}` chooses a Leader;
  - `decks: {P1, P2}` plays custom lists;
  - `draft: true` (or a list of factions) makes those sides bot-draft;
  - each game records both Leaders.

## The new Leaders
| Faction | Leader | Archetype | Power |
|---|---|---|---|
| Humanum | Seraphine, High Priestess (2/11) | Faith | Benediction: at the start of your turn, heal 2 to your most damaged Unit within 2. |
| Humanum | Marshal Corwin (2/11) | Archery | Volley Command: your Ranged (2) Units enter with Ranged (3). |
| Humanum | Queen Aldreth, Forgemother (2/12) | Knights | Your Artifacts cost 2 less (minimum 1). |
| Nereids | Ondine, Voice of the Deep (2/11) | Currents | Undertow: an enemy your spell Pushes or Pulls takes 1 damage. |
| Nereids | Morwen, the Drowned Blade (3/10) | Assassins | Executioner: +1 combat damage against Stunned, Rooted or Poisoned enemies. |
| Nereids | Ketos, Leviathan-Keeper (2/13) | Leviathans | Deepcall: Flood a tile within 2 each turn; Tidemend heals 1 more. |
| Elphin | Nyx'a, Venomweaver (2/11) | Venom | Poison your side applies is 1 stronger. |
| Elphin | Oakheart the Elder (2/14) | Grove | Your Units in Forest gain Armour (1). |
| Elphin | Sylvae, Moonshadow (3/10) | Ambush | On your turn, Units attacking from Forest deal +1 damage. |
| Daemons | Malgrith, the Pyre Priest (2/11) | Sacrifice | Pyre Rite: when your Unit dies, 1 damage to an enemy next to it. |
| Daemons | Vex, Mother of Imps (2/11) | Swarm | Broodmother: every third turn, a Cinder Imp appears if you have none. |
| Daemons | Karzul, the Molten King (3/13) | Molten | Your Flameborn Units ignite their tile when played and get +1 Attack on Flame. |

## Tuning made during testing
- **Corwin** won 82%. Ranged 3 on the Leader plus +1 Range for every Ranged Unit (Longbowman reached 4) was too much. Now: Corwin has Ranged 2, and only Ranged (2) Units are raised, to 3. Result: 55%.
- **Malgrith** won 72%. Pyre Rite reached 2 tiles. Now it hits only enemies next to the Unit that died. Result: 57%.
- **Vex** won 65%, and still 68% with up to 2 Imps; with no power at all she wins 40%. Now: one Imp every third turn, only if you have none. Result: 53%.
- **Karzul**: +1 Health and Ignite. This made no difference to results (40%, level with Azhkar at 42%).
- **Bot drafting** took almost no spells, so its decks had no removal. It now takes spells until it has about 5.
- **Daemons drafted badly** (28%):
  - they got 3 more spells (Searing Brand, Brimstone Chains, Blood Tithe) and a 7-mana Pit Fiend;
  - Chittering Horror, Slag Brute and Magma Hulk got +1 Health;
  - their draft core swaps Pyre Zealot and Immolate for Brimstone Brute and Searing Brand.

## Results

### Every Leader with starter decks
20 games against each other faction's original Leader.

| Humanum | Nereids | Elphin | Daemons |
|---|---|---|---|
| Darius 47 · Seraphine 50 · Corwin 55 · Aldreth 43 | Thalassa 42 · Ondine 48 · Morwen 42 · Ketos 40 | Faelan 63 · Nyx'a 72 · Oakheart 70 · Sylvae 68 | Azhkar 42 · Malgrith 57 · Vex 53 · Karzul 40 |

Compare each Leader with its faction's original Leader (the first in each list). Elphin's starter deck was strong in this sample. Nyx'a, Oakheart and Sylvae are each about 5–9 points above Faelan.

### Drafted decks on both sides
180 games, 30 per pairing, all four terrains.

| Faction | Won–lost–drawn | Win rate | Leader kills |
|---|---|---|---|
| Nereids | 51–34–5 | 57% | 18 |
| Elphin | 47–39–4 | 52% | 13 |
| Humanum | 37–49–4 | 41% | 5 |
| Daemons | 35–48–7 | 39% | 7 |

- **Overall:** the first player won 45%. Leader kills rose to 24% of games, from 5–15% with starter decks. No bot errors.
- **Drafting is a big upgrade over the starter decks.** Starter-deck Daemons won 10 of 72 against drafted opponents. So in a draft match, either both players draft or neither does.
- **Leaders in draft** (about 22 games each, so noisy):
  - Strong: Morwen 18–6, Corwin 15–4, Nyx'a 14–4, Karzul 14–6, Faelan 14–6.
  - Weak: Malgrith 5–19, Darius 5–15, Seraphine 6–17, Azhkar 6–16.

### Pool cards
Impact is the win rate when the card is played by turn 10 minus the win rate when it isn't. Only cards played at least 15 times count.
- **Highest:** Lava Bath +47, Siege Ballista +47, Crossbowman +40, Volley Master +31, Venom Siren +28, Envenom +27, Hawkeye Sentinel +27, Starfall Archer +27.
- **Lowest:** Prayer of Mending −46, Drowned Sentry −38, Nightblade Huntress −37, Soul Bomb −37, Canopy Strike −30, Glade Stalker −25.

## Ranged pass (v0.122.4)
- **Changes kept:**
  - Siege Ballista: Ranged 3 → 2.
  - Hawkeye Sentinel: 3/4 → 3/3.
  - Starfall Archer: 4/5 → 4/4.
  - Venom Siren: 2/3 → 2/2.
  - Corwin's Volley Command now applies only to Ranged (2) Units that cost 3 or less.
- **Tried and reverted:** Crossbowman 2/2 and Volley Master 3/2. They cut Humanum, already the weakest faction, from 41% to 37%.

Re-run, 180 drafted games:

| Faction | Before | After |
|---|---|---|
| Nereids | 51–34–5 (57%) | 59–27–4 (66%) |
| Elphin | 47–39–4 (52%) | 41–44–5 (46%) |
| Humanum | 37–49–4 (41%) | 34–50–6 (38%) |
| Daemons | 35–48–7 (39%) | 36–49–5 (40%) |

- **Leader kills:** 25.6%. **First player:** won 47.6%. **Bot errors:** none.
- **What it shows:**
  - The shooters' impact numbers barely moved. Cheap cards played early in won games score high whatever their stats.
  - Taking stats off shooters doesn't fix balance. The spread comes from Nereids.
  - With 30 games per pairing, each faction's rate is only accurate to about ±5 points.
- **Corwin** is still 15–4, but he is what keeps Humanum competitive.

## Nereid pass (v0.122.5)
Each Leader was forced and drafted against the other three factions, 20 games per pairing:

| Leader | Before | After |
|---|---|---|
| Morwen | 78% (70% with Executioner removed) | 63% |
| Ketos | 58% | – |
| Thalassa | 37% | 45% |

**Changes:**
- **Morwen's Executioner** triggers against Stunned or Rooted enemies only, no longer Poisoned. Her deck poisons nearly everything, so it was almost always on.
- **Abyssal Assassin** loses First Strike: now 4/4, Poison (2), Cloak (1).
- **Thalassa's tide cards:**
  - Floodtide Runner: 3/3 → 3/4.
  - Drowned Sentry: costs 3 instead of 4.

Re-run, 180 drafted games:

| Faction | After the Ranged pass | Now |
|---|---|---|
| Nereids | 66% | 47–37–6 (52%) |
| Elphin | 46% | 44–40–6 (49%) |
| Daemons | 40% | 40–43–7 (44%) |
| Humanum | 38% | 37–48–5 (41%) |

- **Leader kills:** 25%. **First player:** won 46%. **Bot errors:** none.
- **Every pairing is within 16–14**, except Elphin vs Humanum (19–9) and Elphin vs Nereids (11–17).

**Leaders in draft** (about 25 games each):
- **Strong:** Corwin 16–3, Nyx'a 15–3, Karzul 15–4, Faelan 14–4, Morwen 17–9, Ketos 16–8.
- **Weak:** Thalassa 4–11, Malgrith 6–18, Seraphine 6–17, Darius 6–14, Sylvae 6–16.

## Weak-Leader pass (v0.122.7)
**Main finding:** in draft, a Leader's win rate mostly comes from its archetype's cards, because the drafting bot favours them. With archery cards, Oakheart went 15–3; with her own Grove cards she went 6–14. Removing her Taunt or Azhkar's Brimstone Throne changed nothing. Three archetypes had cards the bot can't win with:
- **Grove:** slow, low-Attack Taunt walls.
- **Formation:** low-Attack Shield bodies.
- **Flame:** small Ignite Units and spells that add nothing to the board.

Games that reach the turn limit are decided on board strength, so those decks lost.

**Leader changes**
- **Darius:** Imperial Guard. Your Units with Shield or Taunt enter play with +1 Health.
- **Seraphine:** Benediction now heals 2 on your two most damaged Units anywhere (was: one Unit within 2).
- **Thalassa:** adds Tide Surge. On your turn, your Units on Water or Flood have +1 Attack.
- **Oakheart:** Grovewarden now gives Armour (1) to Taunt Units as well as Units in Forest, and Taunt Units get +1 Attack.
- **Sylvae:** Ambush now applies to Units with Forestwalk as well as Units in Forest.
- **Malgrith:** Pyre Rite deals 2 damage (was 1).
- **Azhkar:** adds Pyre Legion. Your Units with Ignite enter play with +1 Attack and +1 Health. A first try, Searing (+1 damage against enemies on Flame), did nothing.

**Card changes**
- **Formation:** Shieldwall Recruit 2/3, Phalanx Sergeant 3/6, Tower Warden 4/7.
- **Grove:** Sapling Guard 2/4. Mossback Treant 4/6 and Elder Ironbark 6/9, both now Move 2.
- **Flame:** Ember Sprite 2/2, Firebrand Cultist 2/4, Inferno Drake 5/6.

**Tests.** Each Leader was forced and drafted against the other three factions, 20 games per pairing:

| Leader | Before | After |
|---|---|---|
| Darius | 30% | 58% |
| Oakheart | 25% | 48% |
| Azhkar | 20% | 53% |
| Seraphine | 25–30% | 48% |
| Sylvae | about 27% | 43% |
| Thalassa | 37% | 40% |
| Malgrith | 24% | 40% |

**Full run, 180 drafted games**

| Faction | After the Nereid pass | Now |
|---|---|---|
| Elphin | 49% | 53–34–3 (59%) |
| Daemons | 44% | 41–43–6 (46%) |
| Humanum | 41% | 38–47–5 (42%) |
| Nereids | 52% | 38–46–6 (42%) |

- **Leader kills:** 22%. **First player:** won 52%. **Bot errors:** none.
- **Elphin rose** with Oakheart's buff.

In the full run each Leader plays only about 24 games, so its result can be off by about 10 points either way. The forced tests above are more reliable.
- **Steady across every run:** Corwin 16–3, Nyx'a 14–4 and Faelan 15–5 stay on top.
- **Lowest here,** though not in their forced tests: Aldreth 6–16, Malgrith 6–18, Seraphine 7–16 and Thalassa 5–10.

## Archery options (v0.122.8)
**Applied:** Faelan has Ranged (2), down from 3. He was the only Leader with Range 3. A Leader shooting from 3 tiles away is hard to pin down in human games.

The bot almost never attacks with its Leader: with fixed seeds, the 180-game re-run came out identical game for game. In bot games Faelan's results therefore come from his archery cards.

**Tested, not applied** (180 drafted games each, applied temporarily in the browser):

| Option | Corwin / Faelan / Nyx'a | Humanum | Nereids | Elphin | Daemons |
|---|---|---|---|---|---|
| Before | 84 / 75 / 78% | 42% | 42% | 59% | 46% |
| Attacks from 3+ tiles deal 1 less | 63 / 65 / 72% | 38% | 39% | 53% | 57% |
| All Units capped at Range 2 | 37 / 25 / 39% | 31% | 46% | 36% | 68% |
| Card numbers only* | 63 / 65 / 67% | 38% | 43% | 50% | 61% |

\* Card numbers only: Longbowman, Sylvan Archer and Tidecaller go to Range 2; Eagle-Eye Arbalest goes from Range 4 to 3.

**What the tests show:**
- **Every cut to shooting helps Daemons most.** They have only two shooters, so a Daemon trim (Azhkar reached 79%) has to come with any archery cut.
- **Clarity:** the long-range rule adds something new for players to learn. The card-number option only changes numbers printed on cards, so it reads the same on the card as in play.

## Archery pass applied (v0.122.9)
**Range cuts.** These are printed numbers only, and they change the starter decks too:
- Longbowman, Sylvan Archer and Tidecaller: Range 3 → 2.
- Eagle-Eye Arbalest: Range 4 → 3.

**Daemon trim.** Azhkar's Pyre Legion now gives Ignite Units +1 Health only (was +1 Attack and +1 Health). Azhkar reached 79% once archery was cut.

**Re-run, 180 drafted games:**

| Faction | Before the archery pass | Now |
|---|---|---|
| Elphin | 59% | 47–39–4 (52%) |
| Daemons | 46% | 46–38–6 (51%) |
| Nereids | 42% | 42–44–4 (47%) |
| Humanum | 42% | 36–50–4 (40%) |

- **Leader kills:** 21%. **First player:** won 44%. **Bot errors:** none.
- **Spread:** the factions are within 12 points, the closest so far.

**Leaders** (about 24 games each, so each figure can be off by about 10 points):
- **Archery Leaders, down from 75–84%:** Corwin 68%, Faelan 65%, Nyx'a 67%.
- **Morwen:** 63%. **Azhkar:** 50%, down from 79%.
- **Lowest:** Aldreth 20%, Sylvae 29%.

## Aldreth and Sylvae (v0.123.0)
**Why they were weak.** Both powers did almost nothing in bot play. Each Leader was forced and drafted against the other three factions, 20 games per pairing:
- **Aldreth:** 32% with her Knights cards, 20% with Formation cards (Darius wins 58% with those). The bot drafted about one Artifact per ten decks, so her discount never applied.
- **Sylvae:** 37% with her ambush cards, 35% with Grove cards (Oakheart wins about 50% with those). Her ambushers are fragile.

**Changes**
- **Aldreth's Forgemother** keeps the Artifact discount and adds: your Units that cost 3 or more enter play with +1 Attack.
- **Drafting bot:** with Forgemother, it now takes up to 4 Artifacts (1.6 per deck on average).
- **Sylvae's Ambush** adds: your Units with Forestwalk enter play with +1 Health.
- **Tried and reverted:** +1 Health on Shadowleaf Scout, Glade Stalker and Nightblade Huntress. It lifted every Elphin deck (Elphin reached 64%), and Sylvae already gets the Health from her power.

**Leader tests:**

| Leader | Before | After |
|---|---|---|
| Aldreth | 32% | 47% |
| Sylvae | 37% | 52% |

**Full run, 180 drafted games**

| Faction | Before | Now |
|---|---|---|
| Elphin | 52% | 52–29–9 (58%) |
| Humanum | 40% | 41–43–6 (46%) |
| Daemons | 51% | 40–41–9 (44%) |
| Nereids | 47% | 32–52–6 (36%) |

- **Leader kills:** 19%. **First player:** won 45%. **Bot errors:** none.
- **Leaders in this run:** Aldreth 48%, Sylvae 50%.

Nereids dropped although nothing Nereid changed: Elphin and Humanum got stronger. Faction rates here (90 games each) can be off by about 7 points either way. Ondine (29%) and Ketos (31%) are the low Nereid Leaders in this run.

## Aldreth's Forge identity and the Nereid pass (v0.123.1)
**Aldreth: from Knights to Forge.** Her +1 Attack for Units costing 3 or more is gone. Her power is now about Artifacts and Expend abilities:
- Armour (1). Forgemother: your Artifacts cost 2 less (minimum 1) and draw you a card when played, and the first Artifact on each Unit also gives +1 Attack and +1 Health. Your Units' Expend abilities need 1 less AP.
- **Expend:** normally a Unit can Expend only with every AP unspent. Under Aldreth it may Expend after moving one tile, provided it has not attacked.
- **Her archetype is renamed** Forge. It now includes War Engineer.

**Seven new Humanum Forge cards** (the pool is now 83 cards):

| Card | Cost | Effect |
|---|---|---|
| Smith's Hammer | 1 | +1 Attack |
| Chainmail Hauberk | 2 | +2 Health |
| Knight's Lance | 3 | +2 Attack, First Strike |
| Royal Plate | 4 | +2 Health, Armour (1) |
| Standard of the Dawn | 4 | +1 Health, Aura (1): allies gain Shield |
| Field Engineer | 2 | 1/3, Expend: Construct Encampment |
| Siege Sapper | 4 | 3/4, Expend: Construct Encampment |

**Bot fixes found on the way**
- **The bot put every Artifact on its Leader**, the Unit with the most Attack plus Health, and Leaders rarely fight. It now arms a Unit first. This affects every faction.
- **Half of Aldreth's drafts were never offered an Artifact.** Every third offer now includes one.
- **The bot drafts Artifacts** until it holds 5.
- **The bot cannot use Expend yet**, so it avoids engineers in drafts.

**Aldreth tested alone** (60 games):

| Version | Win rate |
|---|---|
| Discount and +1 Attack on the first Artifact | 17% |
| Discount and card draw | 18% |
| Plus Units armed first and Artifacts offered | 28% |
| Plus +1 Attack and +1 Health on the first Artifact | 37% |

In the full run she wins 44%. The bot plays Artifacts and Expend poorly, so a person playing her should do better than these numbers.

**Nereids**
- **Thalassa's Tide Surge:** your Units with Waterwalk or Floodwalk enter play with +1 Attack. The old version (+1 Attack on Water or Flood) scored 20%; she now scores 47%.
- **Maelstrom** deals 2 damage, up from 1. It tested worst among Nereid cards.
- **Tidecaller** has 4 Health, after losing a tile of range earlier.
- **The Nereid draft core** swaps Riptide Lure, their weakest card, for Coral Warden.

**Ondine, before these changes:** 38%. **Morwen:** 47%. **Ketos:** 45%. After them, Ondine scores 42% tested alone.

**Full run** (180 drafted games, no bot errors)

| Faction | v0.123.0 | Now |
|---|---|---|
| Elphin | 58% | 51–28–11 (57%) |
| Nereids | 36% | 41–44–5 (46%) |
| Daemons | 44% | 37–46–7 (41%) |
| Humanum | 46% | 36–47–7 (40%) |

**Leaders far from 50%**
- **Above:** Corwin 79%, Faelan 70%, Nyx'a 61%.
- **Below:** Darius 14%, Malgrith 28%, Seraphine 29%.
- **Aldreth:** 44%. **Sylvae:** 42%.

## What to look at next
1. **Archery is toned down** (see the archery pass above). Corwin, Faelan and Nyx'a still lead at 65–68%.
2. **Humanum's spread is wide:** Corwin wins 79%, while Darius (14%) and Seraphine (29%) lose. Elphin are still highest overall at 57%.
3. **The bot can't use some archetypes well:** ambush (Forest approaches), currents (Push and Pull). Human playtests should judge those before more number changes.
4. **Draft in online rooms** needs server support for picks: step 2 of the draft plan.
5. **Art:** the 12 new Leaders and 76 pool cards use placeholder art.
