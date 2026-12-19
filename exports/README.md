# Runtime catalog exports

`corn_game_runtime_catalog_v0.152.4.json` is the game's final card, Leader, faction and
deck data as the live build holds it **after every runtime script has run** (all the
`*.js` patches that add cards, keywords, Leader abilities and deck changes on top of
`data/*.js`). It was exported from https://corn-game-playtest.onrender.com at v0.152.4
on 19 December 2026. Use it as the source of truth for the Unity port, not `data/cards.js`
on its own.

v0.152.4 = v0.152.2 plus Oakheart's Rootcall and 2 AP; the rest of the catalog is the same.

## Shape

| Key | What it holds |
|---|---|
| `gameVersion`, `exportedAt`, `source` | where and when it came from |
| `counts` | 299 cards (183 Units, 101 Spells, 15 Artifacts), 20 Leaders (10 playable), 27 decks (17 supported), 108 keywords, 92 status rules, 6 factions |
| `rules` | deck size 50, draw-per-turn options, starting hand and Mana, Leader Health multiplier by player count, zone growth, finisher and Flame tuning |
| `factions` | faction records, including Neutral |
| `archetypes` | each faction's four archetypes and their Leader |
| `leaders` | every Leader; `playable: true` for the ten on the setup screen, `archived: true` for the rest |
| `cards` | every card as the game sees it at runtime |
| `decks` | every deck with `cardIds` (in order), `cardCounts`, `size`, `kind` (`leader`, `starter`, `test`, `other`) and `supported` |
| `keywords`, `statusRules` | rules text for every keyword and status |

`supported` is false only for the decks of archived Leaders. The `test` decks (15 and 19
cards) are developer decks; leave them out of deck-parity scenarios.

Five large inline placeholder images were replaced with `"[data-uri omitted]"`; functions
are not included (JSON has none). Every card a deck lists exists in `cards`.
