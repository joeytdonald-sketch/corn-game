// v0.213.0 — Hydras that evolve (the user's idea, 29 Dec): each Head they grow past the ones on their card is a Head of its own
// kind and brings an ability. Four Duneborn cards.
//
//   Hydra Without End   X (at least 3), chosen by the player (xcost.js). Bigger with X, and an ability more at X 3, 6 and 9.
//   Venomcoil Hydra     2nd Head: Poison. 3rd Head: Burrow and Tunnel.
//   Harvest Hydra       Cleave. 3rd Head: Armour.
//   Changing Hydra      The player chooses what its 2nd and 3rd Heads bring, in order, before it is played; both players see it.
//
// A Head it takes over from a Hydra Hatchling (Moult) counts, so it can evolve the moment it is played.
// The first version won 71% of 112 test games (30 Dec), so these are smaller than the ones tried then: see docs/ability_matrix.md.
// Loads after duneborn.js and before the deck lists and moult.js. duneborn.js (growHead) and moult.js (grow) call settle().
(function () {
  "use strict";
  const db = window.CARD_DB, addCard = window.CornExpansionCards?.addCard;
  if (!db || !addCard || typeof playUnitCardAt !== "function" || typeof makeUnitFromCard !== "function") return;
  const VERSION = "0.218.0";
  // What each kind of Head brings. `fits` is the bot's reading of when it is worth having.
  const HEADS = {
    reaping: { name: "Reaping Head", keywords: { Cleave: 1 }, says: "Cleave", why: "Its attacks also hit the enemies to the left and right in front of it." },
    spear: { name: "Spear Head", keywords: { Pierce: 1 }, says: "Pierce (1)", why: "Its attacks go on into whoever stands right behind the target." },
    venom: { name: "Venom Head", keywords: { Poison: 1 }, says: "Poison (1)", why: "What it damages loses 1 Health a turn for 3 turns, whatever armour it wears." },
    delving: { name: "Delving Head", keywords: { Burrow: 1, Tunnel: 1 }, says: "Burrow and Tunnel", why: "It hides under Sand and can travel through it." },
    scaled: { name: "Scaled Head", keywords: { Armour: 1 }, says: "Armour (1)", why: "Each attack on it does 1 less damage, but never less than 1." }
  };
  const ORDER = Object.keys(HEADS);
  const tuning = { xHealth: 0 }; // Hydra Without End: Health on top of X (1 gave Sehkara 61% of 56 games, 30 Dec)
  const STEPS = [[3, { Cleave: 1 }, "Cleave"], [6, { Pierce: 1 }, "Pierce (1)"], [9, { Rampage: 1 }, "Rampage"]];
  const LEAST = 3;
  const size = (x) => { const n = Math.floor(x / 3); return { attack: 2 + n, health: x + tuning.xHealth, heads: Math.max(1, Math.min(3, n)) }; };
  const give = (u, keywords) => { u.keywords = { ...u.keywords }; for (const k in keywords) u.keywords[k] = Math.max(Number(u.keywords[k]) || 0, keywords[k]); };

  // ---- the cards --------------------------------------------------------------------------------
  const H = (id, name, cost, attack, health, keywords, text, flavour, more = {}) => addCard({ id, name, faction: "Duneborn", archetype: "hydra", type: "Unit", cost, attack, health, move: 2, range: 1, keywords: { ...keywords, Sandbound: 1 }, text: `${text} Sandbound.`, flavour, ...more }, "set v0.213");
  const cheaper = (card) => Math.max(0, LEAST - (Number(card?.cost) || 0)); // made to cost less (Harvest Run's Lighter): X counts as that much more
  const least = size(LEAST);
  H("dune_x_hydra", "Hydra Without End", LEAST, least.attack, least.health, { Heads: 1, Cleave: 1 },
    `X (at least 3): you choose how much Mana it takes. It has X${tuning.xHealth ? ` + ${tuning.xHealth}` : ""} Health. X 3: 3 Attack, Heads (1), Cleave. X 6: 4 Attack, Heads (2), and Pierce (1). X 9: 5 Attack, Heads (3), and Rampage. On a Hydra Hatchling, X counts as 1 more.`,
    "The first cut was a mistake. The ninth was a creed.", { xCost: true, xHydra: true });
  H("dune_venomcoil_hydra", "Venomcoil Hydra", 3, 2, 5, { Heads: 1, Evolves: 1 },
    "Heads (1). Evolves: its 2nd Head brings Poison (1), its 3rd Burrow and Tunnel.", "Leave it one head and it is only hungry. The second one hates you.", { evolves: ["venom", "delving"] });
  H("dune_harvest_hydra", "Harvest Hydra", 5, 3, 6, { Heads: 2, Cleave: 1, Evolves: 1 },
    "Heads (2). Cleave. Evolves: its 3rd Head brings Armour (1).", "The corn bows before it. Then the corn is gone.", { evolves: ["scaled"] });
  H("dune_changing_hydra", "Changing Hydra", 4, 3, 5, { Heads: 1, Evolves: 1 },
    "Heads (1). Evolves: before you play it, choose what its 2nd and 3rd Heads bring, and both players see it: Cleave, Pierce (1), Poison (1), Armour (1), or Burrow and Tunnel.", "Ask what it will become. It is still deciding, and it is watching you decide.", { evolves: "choose" });
  const TEXT = "Each Head it grows past the ones on its card brings an ability, in the order shown on the Unit. A Head it takes over from a Hydra Hatchling counts.";
  if (window.KEYWORD_DB) {
    window.KEYWORD_DB.Evolves = { group: "Duneborn", text: TEXT };
    if (window.KEYWORD_DB.XCost) window.KEYWORD_DB.XCost.text = "X card: when you play it, choose X, from its printed minimum up to all your Mana. It spends X Mana; Mana you keep carries over as usual.";
  }
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Evolves = TEXT;

  // ---- growing a Head ---------------------------------------------------------------------------
  const printed = (u) => Number(db[u.cardId]?.keywords?.Heads) || 1;
  // The Heads still to come: [{ kind, at }], at = its place (2nd, 3rd).
  const ahead = (u) => (u?.evolvesV213 || []).slice(u.evolvedV213 || 0).map((kind, i) => ({ kind, at: printed(u) + (u.evolvedV213 || 0) + i + 1 }));
  function settle(u) {
    const plan = u?.evolvesV213;
    if (!plan || !u.alive) return;
    const grown = (Number(u.keywords?.Heads) || 1) - printed(u);
    for (let i = u.evolvedV213 || 0; i < Math.min(grown, plan.length); i++) {
      const k = HEADS[plan[i]];
      u.evolvedV213 = i + 1;
      if (!k) continue;
      give(u, k.keywords);
      log(`${u.name} evolves: a ${k.name} (${k.says}).`);
    }
  }
  // What the bot asks for, and what one gets that comes back without being played: Venom first against armour, Reaping first against a crowd.
  function order(owner) {
    const foes = (typeof state !== "undefined" && state?.units || []).filter((u) => u.alive && u.type !== "Leader" && isFoe(u.owner, owner));
    const hard = foes.filter((u) => u.keywords?.Armour || u.keywords?.Shield || u.keywords?.Plate).length;
    const crowd = foes.some((u) => foes.filter((v) => v !== u && distance(u.pos, v.pos) === 1).length >= 2);
    return hard >= 2 || !crowd ? ["venom", "reaping"] : ["reaping", "venom"];
  }
  const previousMake = makeUnitFromCard;
  makeUnitFromCard = function (card, owner) {
    const u = previousMake.apply(this, arguments), plan = db[card?.id]?.evolves;
    if (u && plan) u.evolvesV213 = Array.isArray(plan) ? plan.slice() : order(owner);
    return u;
  };

  // ---- playing one ------------------------------------------------------------------------------
  let picked = null; // the player's choice for the Changing Hydra being played: { index, heads }
  const okPick = (heads) => Array.isArray(heads) && heads.length === 2 && heads[0] !== heads[1] && heads.every((k) => HEADS[k]);
  const previousPlay = playUnitCardAt;
  playUnitCardAt = function (cardIndex) {
    const owner = state.activePlayer, card = db[state.players[owner]?.hand?.[cardIndex]];
    if (!card?.xHydra && !card?.evolves) return previousPlay.apply(this, arguments);
    const before = new Set(state.units.map((u) => u.id));
    const result = previousPlay.apply(this, arguments);
    const unit = state.units.find((u) => !before.has(u.id) && u.alive && u.cardId === card.id);
    if (!unit) return result;
    if (card.xHydra) {
      const paid = Number(state.lastSpellX) || LEAST, young = window.CornMoult?.growing?.() ? 1 : 0, x = Math.max(LEAST, paid + young + cheaper(card)), s = size(x);
      unit.attack += s.attack - least.attack; unit.maxHealth += s.health - least.health; unit.health += s.health - least.health;
      give(unit, { Heads: s.heads });
      for (const [from, keywords] of STEPS) if (x >= from) give(unit, keywords);
      for (const list of [state.log, state.fullLog]) for (let i = (list || []).length - 1; i >= 0; i--) {
        if (typeof list[i] === "string" && list[i].startsWith(`${owner} plays ${card.name} at`)) { list[i] = list[i].replace(/for \d+ Mana/, `for ${paid} Mana`); break; }
      }
      log(`${unit.name}: X = ${x}${young ? ` (${paid} Mana, and 1 for the Hatchling)` : ""}, ${describe(x)}.`);
    } else if (card.evolves === "choose") {
      if (picked && picked.index === cardIndex && okPick(picked.heads)) unit.evolvesV213 = picked.heads.slice();
      picked = null;
      log(`${unit.name} will grow a ${unit.evolvesV213.map((k) => HEADS[k].name).join(", then a ")}.`);
    }
    settle(unit);
    return result;
  };

  // ---- Hydra Without End, for a given X -----------------------------------------------------------
  const steps = (x) => STEPS.filter(([from]) => x >= from).map((t) => t[2]);
  const describe = (x, more = 0) => { const s = size(x); return `${s.attack + more}/${s.health}, Heads (${s.heads}), ${steps(x).join(", ")}`; };
  const next = (x) => { const t = STEPS.find(([from]) => x < from); return t ? `X ${t[0]} adds a Head and ${t[2]}` : ""; };
  // The card as it would enter for this X, for previews and the bot.
  function at(card, x) {
    if (!card?.xHydra) return card;
    x = Math.max(LEAST, x + cheaper(card));
    const s = size(x), keywords = { ...card.keywords, Heads: s.heads };
    for (const [from, k] of STEPS) if (x >= from) Object.assign(keywords, k);
    return { ...card, attack: card.attack + s.attack - least.attack, health: card.health + s.health - least.health, keywords };
  }
  // How much a bot spends: all of it, unless stopping at a step leaves enough for another card in hand. extra: 1 on a Hatchling.
  function autoX(mana, owner, extra = 0) {
    for (const from of [9, 6, 3]) {
      const step = from - extra;
      if (mana < step) continue;
      const left = mana - step;
      return left && state.players[owner].hand.some((id) => id !== "dune_x_hydra" && (db[id]?.cost || 0) <= left && (db[id]?.cost || 0) > 0) ? step : mana;
    }
    return mana;
  }

  window.CornEvolve = { version: VERSION, HEADS, ORDER, tuning, size, settle, ahead, order, describe, next, at, cheaper, autoX, okPick, choose: (index, heads) => { picked = heads ? { index, heads: heads.slice() } : null; } };
})();
