// Hidden information for online rooms.
//
// The server keeps the real game state. Each player is sent a copy in which the
// hand and deck of every seat they may not see are replaced by placeholder
// tokens ("hidden:P2:deck:4"), so counts stay right but identities never reach
// that player's browser. When a player commits a move, the tokens in their
// state (which may have moved, e.g. from a deck into a hand on a draw) are
// swapped back for the real cards before the state is stored.

import { randomInt } from "node:crypto";

import { ProtocolError } from "./room-manager.js";

export const HIDDEN_ZONES = ["hand", "deck"];
const CARD_PILES = ["hand", "deck", "discard", "graveyard"];
const TOKEN_PATTERN = /^hidden:(P[1-6]):(hand|deck):(\d{1,4})$/;
const TOKEN_IN_TEXT = /hidden:P[1-6]:(?:hand|deck):\d{1,4}/g;
const LOG_KEYS = ["log", "fullLog"];

export function hiddenToken(seatId, zone, index) {
  return `hidden:${seatId}:${zone}:${index}`;
}

export function isHiddenToken(value) {
  return typeof value === "string" && TOKEN_PATTERN.test(value);
}

// A viewer sees their own seat. The host (P1) also sees bot seats, because the
// host's browser plays the bots' turns.
export function canSeeSeat({ viewer, seatId, botSeats }) {
  if (viewer === seatId) return true;
  return viewer === "P1" && botSeats.has(seatId);
}

function seatIdsIn(state) {
  return Object.keys(state?.players || {}).filter((seatId) => /^P[1-6]$/.test(seatId));
}

function drawLinePattern(seatIds) {
  if (!seatIds.length) return null;
  return new RegExp(`\\b(${seatIds.join("|")}) draws (?!a card\\.)(?!\\d+ )[^.\\n]+\\.`, "g");
}

export function redactSnapshot(snapshot, { viewer, botSeats }) {
  if (!snapshot) return null;
  const view = structuredClone(snapshot);
  const { state } = view;
  const hiddenSeats = seatIdsIn(state).filter((seatId) => !canSeeSeat({ viewer, seatId, botSeats }));
  for (const seatId of hiddenSeats) {
    const player = state.players[seatId];
    if (!player || typeof player !== "object") continue;
    for (const zone of HIDDEN_ZONES) {
      if (Array.isArray(player[zone])) player[zone] = player[zone].map((_, index) => hiddenToken(seatId, zone, index));
    }
  }

  const drawLine = drawLinePattern(hiddenSeats);
  if (drawLine) {
    for (const key of LOG_KEYS) {
      if (!Array.isArray(state[key])) continue;
      state[key] = state[key].map((line) => (typeof line === "string" ? line.replace(drawLine, "$1 draws a card.") : line));
    }
  }

  // The active player's in-progress card choice (selected card, spell being
  // cast, its legal targets) belongs to their hand: keep it from other seats.
  if (view.interaction && typeof view.interaction === "object"
    && !canSeeSeat({ viewer, seatId: state.activePlayer, botSeats })) {
    view.interaction.selectedCardIndex = null;
    view.interaction.spellProgress = null;
    view.interaction.legalCache = null;
    if (view.interaction.mode !== "unit") view.interaction.mode = "unit";
  }
  return view;
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Turns a committed state, as the committer saw it, back into the real state.
// `previous` is the stored real snapshot (null before the match starts).
export function resolveHiddenCards(submittedSnapshot, previous, { committer, botSeats }) {
  const snapshot = structuredClone(submittedSnapshot);
  const { state } = snapshot;
  const previousPlayers = previous?.state?.players || {};
  const used = new Set();

  const resolve = (value) => {
    if (typeof value !== "string") return value;
    const match = TOKEN_PATTERN.exec(value);
    if (!match) return value;
    const [, seatId, zone, rawIndex] = match;
    const pile = previousPlayers[seatId]?.[zone];
    const index = Number(rawIndex);
    if (!Array.isArray(pile) || index >= pile.length || used.has(value)) {
      throw new ProtocolError("INVALID_HIDDEN_CARD", "The move refers to a hidden card the server does not have.");
    }
    used.add(value);
    return pile[index];
  };

  for (const seatId of seatIdsIn(state)) {
    const player = state.players[seatId];
    if (!player || typeof player !== "object") continue;
    for (const pile of CARD_PILES) {
      if (Array.isArray(player[pile])) player[pile] = player[pile].map(resolve);
    }
  }

  for (const key of LOG_KEYS) {
    if (!Array.isArray(state[key])) continue;
    state[key] = state[key].map((line) => (typeof line === "string" ? line.replace(TOKEN_IN_TEXT, "a card") : line));
  }

  // A seat the committer cannot see but whose cards arrive as real ids (with no
  // tokens at all) was dealt by the committer's browser, e.g. the host setting
  // up the match. The committer saw that deal, so reshuffle it here.
  for (const seatId of seatIdsIn(state)) {
    if (canSeeSeat({ viewer: committer, seatId, botSeats })) continue;
    const submitted = submittedSnapshot.state.players[seatId];
    const player = state.players[seatId];
    if (!player || !Array.isArray(player.hand) || !Array.isArray(player.deck)) continue;
    const submittedCards = [...submitted.hand, ...submitted.deck];
    if (!submittedCards.length) continue;
    if (!submittedCards.some(isHiddenToken)) {
      const pool = shuffle([...player.hand, ...player.deck]);
      player.hand = pool.slice(0, player.hand.length);
      player.deck = pool.slice(player.hand.length);
    } else if (submitted.deck.some((card) => !isHiddenToken(card))) {
      // A known card was put into a hidden deck: don't let its position be known.
      shuffle(player.deck);
    }
  }
  return snapshot;
}
