# v0.112 — 3- and 4-player free-for-all

## What changed

- **Setup:** Match Setup has a **Players** choice (2, 3 or 4). Players 3 and 4 get their own faction, leader and deck. The bot is two-player only, so it is switched off for 3+ seats.
- **Board:** seat zones are the original P1 triangle rotated around the board centre.
  - 3 players: P1, P2 and P3 on alternate board edges (0°, 120°, 240°).
  - 4 players: 0°, 60°, 180° and 240°, which gives two opposite pairs.
  - Two-player zones are unchanged.
- **Mana Wells** depend on the table size:
  - 3 players: three seam wells at (−4,2), (2,−4) and (2,2), one between each pair of seats. Each is 6 hexes from its two neighbouring Leaders' start tiles and 12 from the third.
  - 4 players: one well between each neighbouring pair of seats, at (−3,3), (−2,−2), (3,−3) and (2,2).
  - 2 players: unchanged, at (±2,0).
- **Turn order:** P1 → P2 → P3 (→ P4). Eliminated seats are skipped, and the round number advances whenever play wraps around, even if P1 is out.
- **Elimination:** a fallen Leader eliminates that seat. Their units leave the board, their hand is discarded, and the last Leader standing wins. Conceding with 3+ seats eliminates only the conceding player. If the last Leaders fall together, the active player wins.
- **Terrain:** after generation, setup clears Mountains toward the centre if any pair of seats cannot reach each other.
- **Threat preview** shows danger from all opponents.
- **Seat strip:** a strip on the board lists each seat's leader health, hand size, wells held and elimination status. Hovering a seat shows its leader damage broken down by attacker.
- **Leader Health (v0.150.6):** Leaders get a third more Health in 3-player games and half again in 4-player games (12 → 16 or 18), because each faces several opponents.
- **Board view (v0.150.6):** the sideways view turns 60° so P2's zone is top-centre. The view fits the tiles to the space left of the Command Rail, and each Leader's portrait takes its own corner (P1 top-left, P2 top-right, P3 bottom-left, P4 bottom-right).
- **Damage ledger:** `state.damageLedger` records each hit as `[round, attacker seat, target seat, leaderHit, amount]`, capped at 600 entries, for playtest analysis.

All game changes live in `multiseat.js`, which loads after `game.js`. With two seats every wrapper defers to the original code. A two-player match produces the same state as v0.111 for the same seed.

## Online rooms

- The host picks **Players** (2–4) before **Create Private Room**. The setup screen then locks to that count. Start unlocks when every seat is filled and connected.
- The server enforces the room's seat count:
  - extra joiners get `ROOM_FULL`;
  - snapshots must have exactly the room's seats (`SEAT_COUNT_MISMATCH`);
  - turns are still checked against the active seat.
- **Skipping a disconnected player:** in 3–4 player rooms, if the active player has been disconnected for 90 seconds (25 before v0.145), the other players see **Skip P#'s Turn (disconnected)**.
  - The server accepts that commit only if the seat really is disconnected, has been for at least 20 seconds (`skipGraceMs`), and the turn actually moves on.
  - Two-player rooms never allow skips.
- **Hands:** when it isn't your turn you see your own hand read-only, and all opponents' hands stay covered. This applies to two-player rooms too.

## Known limits

- Rules are still resolved by the active player's browser. Every browser holds the full state, including other players' hands.
- The 2v2 team mode is not built. It would need team-aware enemy checks, team elimination and teammates seated on adjacent edges.
- The analytics panel (v0.39) still assumes two players. Use `state.damageLedger` or `CornMultiSeat.metadata()` for multi-seat numbers.
- The gold "ready" pulse ring scales around the board origin rather than its own centre, so it drifts a little. This also happens in v0.111 two-player games; it is just more visible on the larger 3–4 player view.
