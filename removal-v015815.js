// v0.158.15 Removal package (playtest: "We need kill spells and damage unit only
// spells across factions").
//
// No Spell could destroy an enemy Unit, and every damage Spell could also hit the
// enemy Leader, while 46 Units have 6 or more Health. These seven Spells target enemy
// Units only. Because they can't reach a Leader, each deals 1 more damage than an
// any-target Spell of the same cost. A kill Spell always does something: its condition
// only turns fair damage into "destroy". Weighted by need and faction identity:
//   Humanum  (least removal)  Crossbow Volley 2  3 damage, 4 if your Ranged Unit is within 2
//                             Royal Execution 5  3 damage; destroy if next to 2+ of yours
//   Daemons  (Sacrifice)      Soul Rend       3  destroy the casting Unit and the target
//                             Hellbrand       3  4 damage, set its tile aflame
//   Nereids  (drowning)       Drag Under      4  3 damage; destroy if on Water or Flood
//   Elphin   (Poison)         Deathbloom      4  2 damage; destroy if Poisoned
//   Sylphs   (Gust)           Skyfall         4  4 damage, then blow it 1 tile
// "Destroy" ignores Shield and Armour (it isn't damage). Cloak and Submerge still hide a
// Unit from it, and Leaders can never be destroyed (the Spells can't target them).
(function () {
  "use strict";
  const VERSION = "0.158.15";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || typeof resolveSingleSpellEffect !== "function") return;

  const S = (faction, archetype, id, name, cost, effects, text, flavour) => ({
    id, name, faction, archetype, type: "Spell", cost, target: "enemy_unit",
    ...(Array.isArray(effects) ? { effects } : { effect: effects }), text, flavour
  });
  const CARDS = [
    S("Humanum", "archery", "humanum_crossbow_volley", "Crossbow Volley", 2,
      { kind: "volley_shot", amount: 3, bonus: 4, reach: 2 },
      "Target an enemy Unit. Deal 3 damage, or 4 if one of your Ranged Units is within 2 of it.",
      "Forty bolts, one word of command."),
    S("Humanum", "formation", "humanum_royal_execution", "Royal Execution", 5,
      { kind: "slay_if", amount: 3, when: "surrounded" },
      "Target an enemy Unit. Deal 3 damage. If it is next to 2 or more of your Units (your Leader counts), destroy it instead.",
      "The Emperor's justice arrives on foot, in ranks."),
    S("Daemons", "sacrifice", "daemon_soul_rend", "Soul Rend", 3,
      { kind: "soul_rend" },
      "Cast from one of your Units, not your Leader. Destroy that Unit, then destroy target enemy Unit.",
      "A soul for a soul. The pit keeps the change."),
    S("Daemons", "flame", "daemon_hellbrand", "Hellbrand", 3,
      [{ kind: "ignite", radius: 0 }, { kind: "damage", amount: 4 }],
      "Target an enemy Unit. Deal 4 damage and set its tile aflame.",
      "The mark goes deeper than skin."),
    S("Nereids", "currents", "nereid_drag_under", "Drag Under", 4,
      { kind: "slay_if", amount: 3, when: "water" },
      "Target an enemy Unit. Deal 3 damage. If it is on Water or Flood, destroy it instead.",
      "The sea does not fight. It simply waits for you to breathe."),
    S("Elphin", "venom", "elphin_deathbloom", "Deathbloom", 4,
      { kind: "slay_if", amount: 2, when: "poisoned" },
      "Target an enemy Unit. Deal 2 damage. If it is Poisoned, destroy it instead.",
      "It flowers only once, and only in the dying."),
    S("Sylphs", "gale", "sylph_skyfall", "Skyfall", 4,
      [{ kind: "damage", amount: 4 }, { kind: "gust", amount: 1 }],
      "Target an enemy Unit. Deal 4 damage, then blow it 1 tile straight away (a blow if it hits something).",
      "What the storm lifts, it also drops.")
  ];

  for (const card of CARDS) {
    if (db[card.id]) continue;
    const entry = { ...card, cardId: card.id };
    if (helpers?.placeholderArt) {
      const art = helpers.placeholderArt(card);
      const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
      const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
      helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
      Object.assign(entry, { artist: "Placeholder", placeholderArt: true });
      helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
      helpers.lockPicture(entry, ["vanity"], vanity);
    }
    db[card.id] = entry;
  }

  // (Painted art comes from art-manifest.js through placeholderArt once it is saved.)

  // ---- rules ---------------------------------------------------------------------------------
  const inWater = (pos) => [Terrain.WATER, Terrain.FLOOD].includes(terrainAt(pos));
  const alliesNear = (owner, pos, reach) => state.units.filter((u) => u.alive && u.owner === owner && distance(u.pos, pos) <= reach);
  function holds(when, target, owner) {
    if (when === "water") return inWater(target.pos);
    if (when === "poisoned") return !!target.statuses?.Poison;
    if (when === "surrounded") return alliesNear(owner, target.pos, 1).length >= 2;
    return false;
  }
  function rangedNear(owner, target, reach) {
    return alliesNear(owner, target.pos, reach).some((u) => u.type === "Unit" && ((u.range || 1) > 1 || hasKeyword(u, "Ranged")));
  }
  function destroy(unit, why) {
    if (!unit || !unit.alive || unit.type === "Leader") return;
    log(`${why} destroys ${unit.name}.`);
    unit.health = 0;
    cleanupDead();
  }
  const ownerOf = (card, target, source) => source?.owner || state.activePlayer || (target.owner === "P1" ? "P2" : "P1");

  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source = null) {
    const kind = String(effect?.kind || "").toLowerCase();
    if (!target) return previousResolve.apply(this, arguments);
    const owner = ownerOf(card, target, source);
    if (kind === "volley_shot") {
      const near = rangedNear(owner, target, Number(effect.reach || 2));
      if (near) log(`${card.name}: your archers are within range.`);
      dealDamage(null, target, Number(near ? effect.bonus : effect.amount) || 0, `${card.name} damage`);
      return;
    }
    if (kind === "slay_if") {
      if (holds(effect.when, target, owner)) destroy(target, card.name);
      else dealDamage(null, target, Number(effect.amount) || 0, `${card.name} damage`);
      return;
    }
    if (kind === "soul_rend") {
      if (source && source.alive && source.type === "Unit" && source.owner === owner) {
        destroy(source, `${card.name} (the price)`);
      }
      destroy(target, card.name);
      return;
    }
    return previousResolve.apply(this, arguments);
  };

  // Soul Rend must be cast from a Unit (it is destroyed), never from the Leader.
  const isSoulRend = (id) => (typeof id === "string" ? id : id?.id) === "daemon_soul_rend";
  if (typeof legalSpellTargets === "function") {
    const previousTargets = legalSpellTargets;
    legalSpellTargets = function (cardId, owner, source) {
      if (isSoulRend(cardId) && source && source.type !== "Unit") return [];
      const list = previousTargets.apply(this, arguments) || [];
      // The bot only trades a Unit for one worth at least as much.
      if (isSoulRend(cardId) && source && typeof v058IsBotTurn === "function" && v058IsBotTurn()) {
        const worth = (u) => Number(db[u.cardId]?.cost) || 0;
        return list.filter((t) => worth(t) >= worth(source) + 1);
      }
      return list;
    };
  }
  if (typeof v028ExplainSpellTargetIssue === "function") {
    const previousExplain = v028ExplainSpellTargetIssue;
    v028ExplainSpellTargetIssue = function (cardId, owner, source) {
      if (isSoulRend(cardId) && source && source.type !== "Unit") return "Soul Rend is cast from one of your Units (and destroys it), not from your Leader.";
      return previousExplain.apply(this, arguments);
    };
  }
  if (typeof v027CardCannotPlayReason === "function") {
    const previousReason = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId = state.activePlayer) {
      const why = previousReason.apply(this, arguments);
      if (why || !isSoulRend(card)) return why;
      const hasUnit = state.units.some((u) => u.alive && u.owner === playerId && u.type === "Unit");
      return hasUnit ? null : "Soul Rend needs one of your Units to cast it from (that Unit is destroyed).";
    };
  }

  // The bot: for a kill Spell, prefer a target the condition holds for, then the costliest.
  if (typeof v058ChooseSpellTarget === "function") {
    const previousChoose = v058ChooseSpellTarget;
    v058ChooseSpellTarget = function (card, targets, owner) {
      const effect = (typeof normalizedSpellEffects === "function" ? normalizedSpellEffects(card) : [card?.effect]).find((e) => e && ["slay_if", "soul_rend", "volley_shot"].includes(e.kind));
      if (!effect || !targets?.length) return previousChoose.apply(this, arguments);
      const worth = (u) => (Number(db[u.cardId]?.cost) || 0) * 10 + (u.health || 0);
      const kills = (u) => effect.kind === "soul_rend" || (effect.kind === "slay_if" && holds(effect.when, u, owner)) ||
        (u.health <= Number(effect.kind === "volley_shot" && rangedNear(owner, u, effect.reach || 2) ? effect.bonus : effect.amount));
      return [...targets].sort((a, b) => Number(kills(b)) - Number(kills(a)) || worth(b) - worth(a))[0];
    };
  }

  // ---- deck swaps (the playable 50-card Leader decks) ---------------------------------------------
  // Humanum gets the most (Darius had no removal Spell but Legion's March). Each swap takes out
  // cheap filler bodies, so every deck keeps its plan and stays at 50 cards.
  const SWAPS = {
    humanum_darius: { out: { humanum_shield_bearer: 2, humanum_war_engineer: 2 },
      in: { humanum_crossbow_volley: 2, humanum_royal_execution: 2 } },
    humanum_seraphine: { out: { humanum_temple_acolyte: 2, humanum_field_chaplain: 2 },
      in: { humanum_crossbow_volley: 2, humanum_royal_execution: 2 } },
    daemon_karzul: { out: { daemon_ashborn_thrall: 2, daemon_brimstone_brute: 2 },
      in: { daemon_hellbrand: 2, daemon_soul_rend: 2 } },
    daemon_malgrith: { out: { daemon_ember_whelp: 2, daemon_imp_trickster: 2 },
      in: { daemon_soul_rend: 2, daemon_hellbrand: 2 } },
    nereid_leader: { out: { nereid_shellback_turtle: 2 }, in: { nereid_drag_under: 2 } },
    nereid_ondine: { out: { nereid_sentinel: 2 }, in: { nereid_drag_under: 2 } },
    elphin_nyxa: { out: { elphin_leafshot_novice: 2 }, in: { elphin_deathbloom: 2 } },
    sylph_zephyra: { out: { sylph_zephyr_sprite: 2 }, in: { sylph_skyfall: 2 } }
  };
  for (const [leaderId, swap] of Object.entries(SWAPS)) {
    const deck = window.DECK_DB[`leader_${leaderId}`];
    if (!deck) continue;
    const ids = [...deck.cardIds];
    for (const [id, n] of Object.entries(swap.out)) {
      for (let i = 0; i < n; i++) {
        const at = ids.lastIndexOf(id);
        if (at < 0) { console.warn(`removal: ${deck.id} has no ${id} to swap out`); break; }
        ids.splice(at, 1);
      }
    }
    for (const [id, n] of Object.entries(swap.in)) for (let i = 0; i < n; i++) if (db[id]) ids.push(id);
    if (ids.length !== deck.cardIds.length) console.warn(`removal: ${deck.id} went from ${deck.cardIds.length} to ${ids.length} cards`);
    deck.cardIds = ids;
  }

  window.CornRemovalV015815 = { version: VERSION, cards: CARDS.map((c) => c.id), swaps: SWAPS, holds, rangedNear };
})();
