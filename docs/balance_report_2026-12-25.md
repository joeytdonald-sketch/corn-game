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
