# Leaders, card pool and draft mode: build progress

The user asked, on 2026-12-15:
- **Three more Leaders per faction** (four each), each playing into a different identity of the faction. You draft a Leader first.
- **Draft mode** against the bot: pick 1 of 3, steered by your Leader's archetype.
- **More cards in the pool**: about 40 different cards per faction.

They also asked: if usage runs out, schedule the remaining steps to finish after it resets. This file is the hand-off: each step lists its status and the files it touches.

## Steps
1. [x] Archetype map plus 12 new Leaders: `leaders.js` (new). Every power was checked in the browser.
2. [x] Simulator: Leader choice per side (`leaders: {Faction: leaderId}`), custom decks (`decks`), and `setupGame(game, i)`: `sim.js`. Every Leader tested against every faction; Corwin, Malgrith and Vex were toned down.
3. [x] Draft mode: `draft.js` (new).
   - "Draft a deck" option in each seat's Deck list.
   - Leader pick (1 of 3), then a fixed core of 10 cards and 20 picks of 1 of 3; keys 1–3 work.
   - Bot seats draft by themselves; seeded from the match seed and seat.
   - Checked in the browser: a hot-seat draft for both seats starts the match with both drafted decks.
4. [x] Simulator draft support: `draft: true` (or a list of factions) makes those sides bot-draft.
5. [x] Card pool: `card-pool.js` (new), 76 cards with archetype tags. Draft pool per faction: Humanum 41, Nereids 45, Elphin 40, Daemons 36.
6. [x] Daemons drafted badly (28%). Fixes: more spells and a 7-drop in their pool, +1 Health on three Units, a better core, and the bot now drafts spells. Now 39%.
7. [x] Final run (180 drafted games) and write-up: `docs/leaders_and_draft_v0_122.md`.

**All steps are done.** A Ranged pass, a Nereid pass and a weak-Leader pass followed (see the write-up). Open follow-ups are listed at the end of the write-up.

## Archetypes (one per Leader)
| Faction | Archetype → Leader |
|---|---|
| Humanum | formation → Darius · healing → Seraphine · archery → Corwin · knights (Artifacts) → Aldreth |
| Nereids | tide → Thalassa · currents (Push and Pull) → Ondine · assassins → Morwen · leviathans → Ketos |
| Elphin | archery → Faelan · venom → Nyx'a · grove (roots, treants) → Oakheart · ambush → Sylvae |
| Daemons | flame → Azhkar · sacrifice → Malgrith · swarm → Vex · molten (Flameborn brutes) → Karzul |

## Leader results (starter decks, 20 games against each other faction's original Leader)
| Leader | First run | After tuning |
|---|---|---|
| Darius / Seraphine / Corwin / Aldreth | 46.7 / 50 / **81.7** / 43.3 | Corwin 55 (now Ranged 2; only Ranged (2) Units gain range, to 3) |
| Thalassa / Ondine / Morwen / Ketos | 41.7 / 48.3 / 41.7 / 40 | – |
| Faelan / Nyx'a / Oakheart / Sylvae | 63.3 / 71.7 / 70 / 68.3 | – (Elphin's starter deck is strong in this sample; Faelan is the baseline) |
| Azhkar / Malgrith / Vex / Karzul | 41.7 / **71.7** / **65** / 40 | Malgrith 56.7 (Pyre Rite: adjacent only); Vex 53.3 (one Imp at a time, every third turn); Karzul 40 (13 Health, Ignite: same results) |

Vex with no power at all: 40%. One free Imp every other turn was worth +28%.

## Notes for whoever resumes
- **Run Node** with `PATH=/private/tmp/claude-501/s/279200314314/scratchpad:$PATH node`.
- **Server:** run `PORT=5199 ELECTRON_RUN_AS_NODE=1 "/Applications/Visual Studio Code.app/Contents/MacOS/Code" server/index.js` in a terminal tab. Restart it after adding a file to `PUBLIC_ROOT_FILES`.
- **Script order** in `index.html`: `daemons.js`, `leaders.js`, `card-pool.js`, `draft.js`, `sim.js`.
- **Simulator:** open `http://127.0.0.1:5199/?sim`, run `await CornSim.run({...})`, and poll it in calls shorter than 40 seconds.
- **Placeholder art:** `CornNewCards.placeholderArt(card)` and `CornNewCards.lockPicture(obj, fields, value)`.
- **Commits** only when the user asks. **Never push.**
