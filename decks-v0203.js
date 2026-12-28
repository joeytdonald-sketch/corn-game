// v0.203: starter decks remade after the 15-Leader round robin of 28 December 2026 (docs/balance_report_2026-12-28.md).
//
// The weakest Leaders were still playing the decks from before the 90-card factions: none of the new cards, few Units that shoot,
// and many Spells that change nothing on the board. Each list below is a whole deck; delete an entry to get the old deck back.
// "name:2" is two copies. Loads after every file that adds cards or edits a deck.
(function () {
  "use strict";
  const db = window.CARD_DB, decks = window.DECK_DB;
  if (!db || !decks) return;
  const LISTS = {
    // Darius: a wall that hits back. More Shield and Taunt bodies for Imperial Guard, Banners and Pikes, 8 Ranged Units (2 before), fewer tricks.
    humanum_darius: `
      shieldwall_recruit:2 shield_bearer smiths_hammer legionnaire:2 phalanx_veteran:2 rose_squire:2 banner_bearer:2 crossbow_volley:2
      aegis war_council:2 knight_errant:2 line_hoplite:2 pike_sergeant:2 scorpion_crew:2 call_to_arms:2 captains_colours
      phalanx_sergeant:2 volley_master:2 longbow_captain:2 halberd_guard:2 knight_commander royal_commander shield_wall
      iron_centurion:2 tower_warden:2 master_arbalester:2 royal_execution praetorian:2 legions_march grand_paladin
    `,
  };
  const PREFIX = { nereid_leader: "nereid_" };
  for (const [leader, text] of Object.entries(LISTS)) {
    const deck = decks[`leader_${leader}`], prefix = PREFIX[leader] || `${leader.split("_")[0]}_`;
    const ids = text.trim().split(/\s+/).flatMap((w) => { const [id, n] = w.split(":"); return Array(Number(n) || 1).fill(prefix + id); });
    const lost = ids.filter((id) => !db[id]);
    if (!deck || lost.length) { console.error(`decks-v0203: ${leader} keeps its old deck`, lost); continue; }
    deck.cardIds = ids; deck.targetSize = ids.length;
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[leader] = ids;
  }
  window.CornDecksV0203 = { version: "0.202.1", leaders: Object.keys(LISTS) };
})();
