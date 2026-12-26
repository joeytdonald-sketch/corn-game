# Balance sims, 25 Dec 2026 (overnight)

Method: paired games (same seed, same deck and map, change off then on), Planner bot "normal/tactician" both sides,
opponents = every other faction's Leaders, 4 maps. Harness: tests/farm/ (runner.js, analyse.py). Proposals only; nothing changed.

## Nereid buff package: 158 games (79 pairs), complete apart from 2 games
Changes tested: Ondine +1 Health; Tidegate gives +1 Health to a Unit played on Flood; Tide-Sovereign heals 2; Call the Tide reaches range 3.

| | off | on |
|---|---|---|
| Nereids overall | 50% | 53% (+3.2, 95% range -9 to +16) |
| Thalassa | 49% | 39% |
| Ondine | 51% | 68% |

- The whole package does very little overall. The Nereids already sit at about 50% in this setup.
- The two Leaders split sharply: Ondine is up, Thalassa is down (40 games each, so each is still noisy).

**Proposal:** don't ship the package as a whole. If anything, test **Ondine +1 Health on its own**, since it is the likeliest cause of the Ondine gain. Leave Thalassa's cards alone.

## Imperial Guard nerf (Shield Units without Taunt under Darius get -1 Health): 51 games (24 pairs), partial
| | off | on |
|---|---|---|
| Darius (Imperial Guard) | 43% | 38% (-6.2, 95% range -31 to +19) |

- Darius wins 43% here without the nerf, so this test gives no sign that he is too strong. The nerf is not justified on this evidence.

**Proposal:** hold the nerf. Re-test only if real games show Darius winning too often.

## Update, 25 Dec (later)

- **Nereid test finished (160 games):** with the package, the Nereids score 51% → 53% (+2.5, range −10 to +15). Ondine goes 52% → 68%, Thalassa 49% → 39%.
- **Why Thalassa drops:** 37 of her 40 games run to the 30-turn limit and are decided on points. With the package on, 15 of her 40 pairs change result: 10 get worse and 5 get better. Most of those changes are a narrow points win becoming a draw or loss, 6 of the 10 on watery maps. She is killed slightly *less* often with the package (3 times vs 4). The healing and longer Call the Tide don't make her weaker; they seem to keep the bot near water healing and pulling tides instead of scoring. With 15 changed pairs this could be chance. Her real problem is that her games stall.
- **Imperial Guard:** stopped at 79 of 160 games on the user's call. Darius stays as he is: 50% without the nerf, 41% with it.

## Leader-kill baseline at 20 games per faction (25 Dec, 19:30)

v0.191.1, no rule changes. 69 games, Normal Planner bots on a fixed thinking budget (tpm 0.6), 40-round cap,
4 maps. Only a Leader kill is a win; a game that reaches round 40 is a draw (no points tiebreak).
44 of 69 games (64%) ended in a kill, after 26 rounds on average.

**The first player won 31 of the 44 kills (70%).** Kill rate as P1 45%, as P2 19%. The early games
were not seat-balanced (Daemons 23 games as P1, 6 as P2; Duneborn 6 and 15), so the table below
also gives each faction's kills against what its seats alone would predict.

| Faction | Games | Kills won | Kills lost | Draws | Score | Net vs seat-expected |
|---|---|---|---|---|---|---|
| Sylphs | 23 | 10 | 6 | 7 | 59% | +5.8 |
| Daemons | 29 | 14 | 6 | 9 | 64% | +3.6 |
| Elphin | 22 | 8 | 6 | 8 | 55% | +2.5 |
| Humanum | 20 | 4 | 6 | 10 | 45% | -1.0 |
| Nereids | 23 | 8 | 8 | 7 | 50% | -1.3 |
| Duneborn | 21 | 0 | 12 | 9 | 21% | **-9.7** |

Leaders (net vs seat-expected): Nyxa +5.3, Ondine +5.0, Karzul +3.7, Voltaris +3.3, Zephyra +2.5,
Seraphine +0.5, Malgrith -0.1, Darius -1.5, Oakheart -2.7, Yusef -3.0, **Thalassa -6.3, Sehkara -6.7**.

Round robin (row vs column, kills won-lost-draws):

| | Daemons | Elphin | Humanum | Nereids | Sylphs | Duneborn |
|---|---|---|---|---|---|---|
| Daemons | — | 4-2-1 | 2-2-3 | 3-1-2 | 2-1-1 | 3-0-2 |
| Elphin | 2-4-1 | — | 2-0-3 | 1-1-1 | 1-1-1 | 2-0-2 |
| Humanum | 2-2-3 | 0-2-3 | — | 0-1-0 | 0-1-1 | 2-0-3 |
| Nereids | 1-3-2 | 1-1-1 | 1-0-0 | — | 3-4-3 | 2-0-1 |
| Sylphs | 1-2-1 | 1-1-1 | 1-0-1 | 4-3-3 | — | 3-0-1 |
| Duneborn | 0-3-2 | 0-2-2 | 0-2-3 | 0-2-1 | 0-3-1 | — |

Kill rate by map: Balanced 78%, Forested 81%, Watery 54%, Rugged 45%.

### What 20 games can and can't say
- Margins are about ±20 points per faction, so only the two extremes are clear: the first-player edge
  and the Duneborn. Everything between 45% and 64% could be noise.
- Each matchup cell has 1-10 games: read the table for gaps (Duneborn has no kill in any column), not for matchups.

### Balance suggestions (proposals only; nothing changed)
1. **Test a second-player catch-up** (highest priority: it affects every game). The simplest options: P2
   draws one extra card in the opening hand, or P2 gets a one-time +1 Mana on its first turn. Paired test,
   about 40 games, then check that P1's share of kills falls toward 55%.
2. **Duneborn, two different problems:**
   - *Sehkara gets killed* (0 won, 8 lost, 1 draw; she lost twice even as P1). Proposal: raise the
     Leader's Head cap from 2 to 3 (tuning.leaderHeadCap), so the Hydra Leader grows sturdier as she
     survives hits. This is her identity already, just more of it.
   - *Yusef can't finish* (0 won, 4 lost, 8 draws: most of his games reach round 40). Proposal: lower
     the Sun finisher's Sand requirement from 30% to 20% of the board (tuning.sandShare), so his win
     condition arrives before the round cap.
3. **Thalassa** has now gone 0 kills in 89 games across two batches, so this is not noise, even as P1.
   Proposal: look at her kit before any number change (Spellveil, Tide-Sovereign, Call the Tide):
   the bot may be misusing Call the Tide, which a human game would show quickly.
4. **Hold on the top end** (Sylphs, Daemons, Nyxa, Ondine, Karzul). None is clearly above noise
   once seats are counted; fix the seat edge first, then re-measure.
5. **Rugged map** stalls (45% kills against ~80% on Balanced and Forested). Worth a look at how much
   blocking terrain it places, separately from the factions.

Suggested order: (1) the seat test, because it changes every other number; then (2) the two Duneborn
tweaks as one paired test; then decide whether to push to 30 games.
The run continues toward 30 games per faction until 22:00 (results added to this baseline).

## Duneborn after v0.192 (26 Dec, old bot)
Each Duneborn Leader against the 10 other Leaders, once going first and once going second, on the Balanced map:
40 games, plus 5 extra Sehkara games (2 v Karzul, 2 v Malgrith, 1 v Nyxa) played before the test was shortened.
Only a Leader kill is a win; round 40 is a draw. Bot errors: 0.

| | Games | Won | Lost | Drawn | Score | Baseline score |
|---|---|---|---|---|---|---|
| Sehkara | 25 | 1 | 11 | 13 | 30% (±18) | 18% |
| Yusef | 20 | 2 | 7 | 11 | 38% (±21) | 42% |
| Duneborn | 45 | 3 | 18 | 24 | 33% (±14) | 31% |

- **No measurable change.** The baseline also used other maps, so the comparison is not exact.
- Going first / second: Sehkara 38% / 21%, Yusef 55% / 20%. The first player made 16 of the 21 kills.
- Per game, Yusef hid 14.8 Glass Traps, 1.9 were sprung and 7.3 Units were Fused. Sehkara fed 0.3 times.
- Over half the games were draws, so this bot may not show what the cards can do.

**Second opinion, not a balance test:** 758 practice games of the new bot (Strategist, branch `bot/strategist`) against
itself, with short thinking time, varied play styles, all maps and uneven match-up counts. Zephyra 89%, Voltaris 86%, Seraphine 70%,
Nyxa 70%, Karzul 60%, Yusef 48%, Malgrith 44%, Oakheart 38%, Darius 34%, Ondine 31%, Thalassa 19%, Sehkara 12%.
Player 1 won 355 and Player 2 won 338, with 65 undecided, so the first-player edge above may belong to the old bot.

**Next:** no card changes from this. Rerun all 12 Leaders with `tests/farm/balance.cjs` once Strategist has beaten the
old Normal bot in its 96-game match.
