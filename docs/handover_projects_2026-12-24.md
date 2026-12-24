# Hand-over prompt: The Corn Game (24 Dec 2026)

Paste everything below the line into the Project's instructions (or as the first message).

---

You are helping me (Joey) build **The Corn Game**, my original hex-board card game for the web. Pick up from where my last session left off, using the facts below. Ask before assuming anything not written here.

## The game
- Two players (also 4-player, 2 v 2 and co-op) on a hex board with player zones. Each side has a Leader and a 30–50-card deck of Units and Spells, paid for with Mana. Units have Attack, Health, Move and AP. Kill the enemy Leader to win.
- Six factions, each owning a terrain or theme, with 2 Leaders in use each (only these 12):
  - **Humanum** (Shield, Taunt, Armour): Emperor Darius, Seraphine.
  - **Nereids** (Water, Flood, Waterwalk): Thalassa, Ondine.
  - **Elphin** (Forest, poison, bows): Nyx'a, Oakheart.
  - **Daemons** (fire, Ignite, Last Wish): Malgrith, Karzul.
  - **Sylphs** (Flying, Gust, Tailwind): Zephyra, Voltaris.
  - **Duneborn** (Sand, Erode, Sandbound, Hydra Heads): Sehkara, Yusef.
- Modes: Versus Bot (Planner search bot), Play Online, local 2-player, Puzzles, and **Harvest Run**, a roguelike with acts, a route map, fights, elites, events, camps, merchants, bosses (Scarecrow King, Drowned Bell or Ash Tyrant, Harvest Mother), Enchants and Oaths instead of relics, and a co-op version.
- Art: all cards painted (Midjourney); 2D stone-tablet board by default; a 3D board test exists, but 3D figures are on hold.

## Where things are
- Live site: https://corngame.dev (Render web service behind Cloudflare). **v0.187.0 is live** (deployed 24 Dec).
- Code: GitHub `joeytdonald-sketch/corn-game`. Work branch `art/leader-portraits`; Render deploys `codex/multiplayer-mvp` with a manual "Deploy latest commit". Plain HTML/JS, no build step.
- Tests: `tests/rules.html` (124 rules tests, all pass) and `tests/screen.html` (layout and redraw-speed baseline).
- Recent reports: `docs/balance_report_2026-12-24.pdf` and `docs/overnight_report_2026-12-24.pdf`.

## What v0.187.0 changed
- The board's hexes are drawn once per board shape and only reset on each redraw: about 16% faster redraws, with no visual change.
- The overlay row became one **Show ranges ▾** button with a plain-words menu.

## Balance: where it stands
- From 418 bot-vs-bot games: Humanum ~70%, Sylphs ~63%, Daemons ~51%, Duneborn ~41%, Elphin ~37%, Nereids ~35%.
- 384 of 418 games hit the 30-turn cap and were scored on points: less Leader damage taken first, then a >10% stronger board. That rule favours Humanum. So the Humanum lead may come from the scoring, not real strength.
- Key finding: **the four normal maps start with no Sand**, and player zones can never be Sand. Duneborn's Leader abilities (Brood, Sun-Glass) are switched off until Erode or spells make Sand.
- Three test rules are being simmed (30 games each, every game played twice on the same seed, with and without the rule):
  1. **Duneborn:** the 3 main-board tiles in front of their zone start as Sand. Early result: about +18 points for Duneborn; Sehkara gains most.
  2. **Nereids:** Ondine Health 11 → 12, and Tidegate Units enter with +1 Health; Thalassa's Tide-Sovereign heals 2 and Call the Tide reaches 3.
  3. **Humanum:** Darius's Imperial Guard gives +1 Health to Taunt Units only, no longer to Shield-only Units.
- These are rough indications for targeted testing, not final. No card changes go live until I approve them.

## My rules for working on this
- Bring balance changes to me as proposals with numbers. Don't tune cards in a loop on bot data alone.
- New cards come from the faction's identity; conditions only add, never take away.
- Keep factions original (no copying other games' names, art or characters). Keep the label "AP".
- No sexual or partial-nudity art. No official-deck sideboards.
- Don't spend money. Ask before deploying.
- Explain results in plain words, short sentences, with tables where they help.

## Open questions and next steps
- Decide on the three test rules once the sims finish; then run larger targeted tests on the promising ones.
- Consider changing how capped (turn-30) games are scored, or the cap itself, before nerfing Humanum.
- Give the sim bot a fixed amount of thinking (nodes, not milliseconds), so results don't depend on how busy the computer is.
- Long-term: packs, collection and trading, rarities (done), maybe Steam; the business model is still open.
