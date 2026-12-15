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

## What to look at next
1. **Ranged is still the bot's best plan.** Five of the eight highest-impact pool cards are shooters, and Corwin leads Humanum in draft. Options:
   - drop Siege Ballista to Ranged 2;
   - make Crossbowman 2/2;
   - give Corwin's boost only to Units that cost 3 or less.
2. **Melee ambush cards underperform** (Nightblade Huntress, Glade Stalker). The bot doesn't plan Forest approaches, so Sylvae's archetype may test worse than it plays. That calls for a human playtest, not a nerf or buff.
3. **Daemons and Humanum trail in draft** by about 15 points. The next Daemon lever is the flame archetype's payoff cards: more Flameborn bodies that gain from fire.
4. **Draft in online rooms** needs server support for picks: step 2 of the draft plan.
5. **Art:** the 12 new Leaders and 76 pool cards use placeholder art.
