// v0.143 X-cost Spells (playtest request).
//
// An X Spell spends all your current Mana (at least its printed minimum).
// X is the Mana spent, and effects marked `perX` grow with it:
// amount = amount + perX × X. Each new card goes into one starter deck in
// place of a card that does a similar job, and into the draft pool.
(function () {
  "use strict";

  const VERSION = "0.143.0";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || !helpers) return;

  // ---- the rule ------------------------------------------------------------------
  let currentX = 0;
  const previousSpend = spendManaForCard;
  spendManaForCard = function (card) {
    if (!card?.xCost) return previousSpend.apply(this, arguments);
    const player = activePlayer();
    const min = Number(card.cost) || 0;
    if (player.manaCurrent < min) throw new Error(`Not enough Mana. ${card.name} needs at least ${min}.`);
    currentX = player.manaCurrent;
    player.manaCurrent = 0;
    if (state) state.lastSpellX = currentX;
    log(`${card.name}: X = ${currentX}.`);
    // Let other wrappers (Static, mulligan) see a Spell was cast, at no extra cost.
    return previousSpend.call(this, { ...card, cost: 0, xCost: false });
  };

  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source) {
    if (card?.xCost && effect?.perX) {
      const x = Number(state?.lastSpellX ?? currentX) || 0;
      const scaled = { ...effect, amount: (Number(effect.amount) || 0) + Number(effect.perX) * x };
      const args = Array.from(arguments);
      args[1] = scaled;
      return previousResolve.apply(this, args);
    }
    return previousResolve.apply(this, arguments);
  };

  // ---- the cards -----------------------------------------------------------------
  const CARDS = [
    {
      id: "humanum_war_council", name: "War Council", faction: "Humanum", type: "Spell", cost: 2, xCost: true,
      target: "ally", effects: [{ kind: "draw", amount: -1, perX: 1 }],
      text: "X (at least 2): spend all your Mana. Draw X − 1 cards.",
      flavour: "Every captain speaks. The Emperor listens, then decides."
    },
    {
      id: "nereid_crushing_tide", name: "Crushing Tide", faction: "Nereids", type: "Spell", cost: 2, xCost: true,
      target: "enemy", effects: [{ kind: "damage", amount: 0, perX: 1 }],
      text: "X (at least 2): spend all your Mana. Deal X damage to target enemy.",
      flavour: "The sea is patient until it isn't."
    },
    {
      id: "elphin_lifebloom", name: "Lifebloom", faction: "Elphin", type: "Spell", cost: 2, xCost: true,
      target: "ally", effects: [{ kind: "draw", amount: 1 }, { kind: "heal", amount: 0, perX: 1 }],
      text: "X (at least 2): spend all your Mana. Draw 1, then heal target ally X.",
      flavour: "The grove gives back everything you give it."
    }
  ];
  for (const card of CARDS) {
    if (db[card.id]) continue;
    const art = helpers.placeholderArt(card);
    const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    db[card.id] = entry;
  }

  // One copy into each starter, replacing a card with a similar job.
  const SWAPS = [
    ["humanum_starter", "humanum_call_to_arms", "humanum_war_council"],
    ["nereids_starter", "nereid_tidal_bolt", "nereid_crushing_tide"],
    ["elphin_starter", "elphin_moonwell_ward", "elphin_lifebloom"]
  ];
  for (const [deckId, out, add] of SWAPS) {
    const deck = window.DECK_DB[deckId];
    if (!deck || deck.cardIds.includes(add)) continue;
    const at = deck.cardIds.indexOf(out);
    if (at >= 0) deck.cardIds.splice(at, 1, add);
  }

  if (window.KEYWORD_DB) window.KEYWORD_DB.XCost = { group: "Spell", text: "X Spell: spends all your Mana (at least the printed minimum); X is the Mana spent." };

  window.CornXCost = { version: VERSION, cards: CARDS.map((c) => c.id) };
})();
