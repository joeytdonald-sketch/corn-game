# What the sims taught us about the player-facing bots (24 Dec 2026)

Based on about 600 bot-vs-bot games (418 balance games on 20–24 Dec, plus today's paired tests), 18 Harvest Run soak runs, and the three human-vs-bot match logs reviewed on 22 Dec. These are notes for improving the bots people play against, not balance decisions.

## 1. The bot doesn't close games out
- 384 of 418 sim games (92%) reached the 30-turn cap. Leader kills: 23% of games in the first batch, 2% in the second.
- People can see this. A Normal or Hard bot that never goes for the Leader feels passive, and long games feel like a stalemate.
- **Idea:** a "finish it" mode once the enemy Leader is in reach. Score the Leader's missing Health more steeply as it drops, and search attack lines on the Leader first, the way cards are searched first since v0.158.21.

## 2. The bot's strength depends on the device
- The Planner thinks against the clock (Normal 400 ms, Hard 800 ms a decision). In the second batch, five sims shared one browser process, and the bots got noticeably weaker: Units destroyed per game fell from 26 to 10.
- In play, the same thing happens on a slow phone, a laptop on battery, or when another tab is busy. "Hard" on a phone is not "Hard" on a desktop.
- **Idea:** give play a minimum number of trials per decision as well as the time limit (v0.187.1 added a trial budget for sims). On a fast device nothing changes; on a slow one the bot takes a little longer per move but stays as strong. Show "thinking…" if a move takes over about 1 s.

## 3. Some factions need a stronger bot than others
- With weaker bots, Elphin fell from 60% to 27% and Sylphs rose from 51% to 69%. Elphin's poison, ranged units and Forest positioning only pay off with deeper search; Sylphs' flying and Gust are simple to use well.
- So a bot playing Elphin, Nereids or Duneborn on Easy is much weaker than a bot playing Sylphs or Humanum on Easy.
- **Idea:** tune difficulty per faction. Give the complex factions a slightly bigger budget at each level, or measure each faction's bot win rate per level and even them out. Suggest simpler factions to new players.

## 4. Terrain factions are under-used by the bot
- Nereids are the weakest faction in every batch, and the 22 Dec human logs showed the bot never cast Nereid terrain and utility spells. v0.163.0 fixed part of that by valuing carried-over Mana correctly.
- Duneborn start every normal map with no Sand. Early Sand helps Sehkara most (+35 points in the early test data): her Brood only works while she stands on Sand.
- **Idea:** score positions with "is my Leader's ability switched on?" (Sehkara on Sand, Thalassa on Water or Flood, Zephyra's Tailwind tiles). Have the bot set up its own terrain (Erode, Flood) before it needs it.

## 5. The bot plays Harvest Run fights as if they were Rout
- The soak runs needed a special flow mode, because the bot can't play objectives: Seize the centre, Escort the Caravan, Hold the Heartland, Breach the Shrine and Nest, Hunt the Quarry.
- This matters for co-op Harvest Run and for the enemy side of objective fights: an enemy that ignores the objective is easy to beat.
- **Idea:** an objective term in evaluate() for each fight type: distance of the Caravan to the zone, Units on the centre tile, Shrine and Nest Health, Quarry Health and distance. It would serve both the enemy AI and an auto-play helper.

## 6. Bad trades and stalls (from the human games)
- Humans won all 3 logged games, including against Hard. The bot made bad trades (5 kills to 13 losses), took almost no Mana from Wells (fixed in v0.163.0) and stalled late, holding 7–10 cards with 8 unspent Mana.
- Not re-tested against people since v0.163.0.
- **Idea:** log a few more human-vs-bot games on v0.187 (the match-stats sheet already collects them) before more bot work, to check which of these are still real.

## 7. The bot is weaker as P1
- At v0.153 the Planner won 10/15 games as P2 but only 5/15 as P1. In the 418-game set, P1 won about 49%, so this looks mostly fixed; worth re-checking per level.

## 8. A fixed budget makes the bot repeatable
- With a fixed trial budget, the same seed plays the same game move for move (checked on v0.187.1).
- That makes daily runs, puzzles and shared Harvest Run codes fair (everyone meets the same enemy moves), and lets a bug report replay exactly.
- **Idea:** use the fixed budget for daily runs and shared-code runs, and record the seed in match logs.

## Suggested order
1. Minimum-trial floor in play (2), the cheapest fix for the most players.
2. Closing out games (1).
3. Objective scoring for Harvest Run (5).
4. Leader-ability and terrain set-up scoring (4).
5. Per-faction difficulty tuning (3), measured with the fixed sim budget.
