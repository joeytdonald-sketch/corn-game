# A/B trial: board objective tiles (v0.137.0, 2026-12-16)

800 bot-vs-bot games: 4 boards x 200 games. All 10 pairings of the 5 factions
(no mirrors), 20 games each, starter decks, the four terrain presets in turn,
30-round limit. Every board used the same seeds, so only the tiles differ.

Boards
- A, today: no extra tiles.
- B, Sanctuary at (-4,0) and (4,0): your Unit or Leader there heals 2 at the start of your turn.
- C, Ruins at the same two tiles: your Unit there draws a card at the start of your turn; 2 cards per Ruins.
- D, Portal pair at (-3,3) and (3,-3): moving onto one steps you out of the other, if it is empty.

The bot heads for these tiles the same way it heads for Mana Wells.

| Measure | A today | B Sanctuary | C Ruins | D Portal |
| --- | --- | --- | --- | --- |
| Games ending in a Leader kill | 16% | 7.5% | 20.5% | **29%** |
| Turns with no attack | 49.3% | 49.4% | 50.4% | **42.5%** |
| Round of the first attack | 5.6 | 5.6 | 5.9 | **4.2** |
| Attacks per game | 43.3 | 44.3 | 43.4 | 46.3 |
| Leader damage per game | 3.0 | 1.6 | 3.3 | 4.8 |
| Round of the kill, when there is one | 22.9 | 26.5 | 23.2 | 22.3 |
| Draws | 4% | 4% | 6% | 3.5% |
| P1 (first player) win rate | 50.5% | 48.4% | 50.5% | 49.2% |
| Faction win-rate spread (best minus worst) | 30 pts | 23.7 pts | 36.2 pts | 48.8 pts |
| Tile used | - | 2.3 heals/game, in 72% of games | 3.7 searches/game | 20 trips/game |

Faction win rates
| Faction | A | B | C | D |
| --- | --- | --- | --- | --- |
| Daemons | 65 | 60 | 52.5 | 71.3 |
| Elphin | 35 | 41.3 | 26.3 | 22.5 |
| Humanum | 50 | 46.3 | 43.8 | 47.5 |
| Nereids | 36.3 | 36.3 | 50 | 51.3 |
| Sylphs | 53.8 | 56.3 | 62.5 | 48.8 |

Reading it
- Portals nearly double decisive games (16% to 29%), start fights about 1.5
  rounds sooner and cut idle turns. They also widen the faction gap: Elphin
  drop to 22.5%, likely because their Forest-based defence is skipped.
- Ruins help a little (20.5% kills), but that's within noise at 200 games.
- Sanctuaries make games slower and less decisive (7.5% kills), though they
  narrow the faction gap. Healing on the middle row rewards sitting still.
- With 200 games per board, differences under about 5 points are noise.

Caveats: bots play worse than people and don't plan around these tiles
beyond walking to them. Treat this as a guide for which boards to playtest.

Try a fixed trial layout: add ?trial=portal, ?trial=ruins or
?trial=sanctuary to the address. Local play only, and both players must use
the same address in an online match.

## Follow-up: the "New tiles" setup option (v0.138.0)

With "New tiles" ticked, each seed adds two of the three kinds as mirrored
pairs at seeded spots. 200 bot games, same setup as above:

| Measure | Today (from above) | New tiles |
| --- | --- | --- |
| Games ending in a Leader kill | 16% | 24% |
| P1 win rate | 50.5% | 47.1% |
| Faction spread | 30 pts | 33.7 pts (Sylphs 62.5, Humanum 60, Daemons 53.8, Nereids 31.3, Elphin 28.8) |
| Bot errors | 0 | 0 |
