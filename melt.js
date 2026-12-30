// v0.212.0 — Melt: Karzul's blade takes a Unit's defences away, and five cards for his army (the user's ideas, 29-30 Dec).
//
//   Melted           It loses its Armour, Shield and Plate for good, and can't gain any until it is Cleansed. An Aura's Shield doesn't help it either.
//   Molten Blade     (molten-king.js: his hits meet no Armour, Shield or Plate) What his hits damage is Melted, attacking or striking back.
//   Meltbite         The same for a Unit's own attacks (Slag Spitter).
//   Meltdown         2 Mana: Melt an enemy, then 2 damage.
//   Turn the Blade   3 Mana: an enemy Unit attacks another enemy Unit in its reach, and is struck back.
//   White Heat       1 Mana: an allied Unit gains Haste, and +1 Attack this turn.
//   Slag Spitter, Ember Charger   Flameborn Units.
// Loads before the deck lists and before molten-king.js, whose rules wrap these.
(function () {
  "use strict";
  const db = window.CARD_DB, addCard = window.CornExpansionCards?.addCard;
  if (!db || !addCard || typeof armourReduction !== "function") return;
  const VERSION = "0.214.0";
  const tuning = { sunder: 1 };
  const GUARDS = ["Armour", "Shield", "Plate"];
  const TEXT = "It has lost its Armour, Shield and Plate, and can't gain any until it is Cleansed.";
  const addKeyword = (name, group, text) => {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  };
  addKeyword("Melted", "Status", TEXT);
  addKeyword("Meltbite", "Flame", "What its attacks damage is Melted: it loses its Armour, Shield and Plate for good, and can't gain any until it is Cleansed.");

  // ---- the status -------------------------------------------------------------------------------
  const melted = (u) => !!u?.statuses?.Melted;
  function strip(u) {
    const had = GUARDS.filter((k) => u.keywords?.[k]);
    if (had.length) { u.keywords = { ...u.keywords }; for (const k of had) delete u.keywords[k]; }
    return had;
  }
  const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0] || "");
  function melt(u, by) {
    if (!u?.alive || u.health <= 0 || melted(u)) return false;
    const had = strip(u);
    u.statuses = { ...(u.statuses || {}), Melted: { name: "Melted", value: 1, duration: null } };
    log(`${by} Melts ${u.name}${had.length ? `: its ${names(had)} ${had.length > 1 ? "are" : "is"} gone` : ""}.`);
    return true;
  }
  // Whatever it is given while it is Melted does not hold.
  const sweep = () => { for (const u of state?.units || []) if (u.alive && u.statuses?.Melted) strip(u); };
  const previousStart = startTurn;
  startTurn = function () { const result = previousStart.apply(this, arguments); sweep(); return result; };
  const previousCleanup = cleanupDead;
  cleanupDead = function () { const result = previousCleanup.apply(this, arguments); sweep(); return result; };

  const previousArmour = armourReduction;
  armourReduction = function (defender) { return melted(defender) ? 0 : previousArmour.apply(this, arguments); };
  const previousShield = shieldReductionDetail;
  shieldReductionDetail = function (defender) { return melted(defender) ? { amount: 0, fromAura: false } : previousShield.apply(this, arguments); };

  // ---- who Melts by hitting ---------------------------------------------------------------------
  const sunders = (u) => !!tuning.sunder && !!window.CornMoltenKing?.bladed(u);
  // resolveAttack (game.js) calls this for each hit that did damage; back: it was a strike back.
  function hit(striker, target, back) {
    if (sunders(striker)) melt(target, `${striker.name}'s Molten Blade`);
    else if (!back && hasKeyword(striker, "Meltbite")) melt(target, striker.name);
  }

  // ---- the cards --------------------------------------------------------------------------------
  const base = { faction: "Daemons", archetype: "molten" };
  const unit = (id, name, cost, attack, health, keywords, text, flavour) => addCard({ id, name, ...base, type: "Unit", cost, attack, health, move: 2, range: keywords.Ranged || 1, keywords, text, flavour }, "set v0.212");
  const spell = (id, name, cost, target, effects, text, flavour) => addCard({ id, name, ...base, type: "Spell", cost, target, effects, text, flavour }, "set v0.212");
  spell("daemon_meltdown", "Meltdown", 2, "enemy", [{ kind: "melt" }, { kind: "damage", amount: 2 }],
    "Melt target enemy: it loses its Armour, Shield and Plate, and can't gain any until it is Cleansed. Then deal 2 damage to it.", "He paid for the best shield in the city. It ran down his arm.");
  spell("daemon_turn_the_blade", "Turn the Blade", 3, "enemy_unit", [{ kind: "turn_blade" }],
    "Target enemy Unit attacks another enemy Unit in its reach (the one that costs your enemy most), and is struck back. If there is none, it strikes itself.", "The hand is still yours. The heat in it is mine.");
  spell("daemon_white_heat", "White Heat", 1, "ally", [{ kind: "white_heat" }, { kind: "turn_attack", amount: 1 }],
    "Target allied Unit gains Haste, and +1 Attack this turn.", "Red is a warning. White is a promise.");
  unit("daemon_slag_spitter", "Slag Spitter", 3, 2, 4, { Ranged: 2, Flameborn: 1, Meltbite: 1 },
    "Ranged (2). Flameborn. Meltbite: what its attacks damage is Melted (it loses its Armour, Shield and Plate, and can't gain any until it is Cleansed).", "It eats the armour first. It likes the crust.");
  unit("daemon_ember_charger", "Ember Charger", 4, 4, 4, { Haste: 1, Flameborn: 1 }, "Haste. Flameborn.", "By the time you hear the hooves, the grass behind you is burning.");

  // What a turned Unit does: { foe, hit, back }; foe null: it strikes itself.
  const blow = (from, to) => combatDamageAfterReductions(attackValue(from), shieldReductionDetail(to, from).amount + armourReduction(to, from));
  const costOf = (u) => db[u.cardId]?.cost || 1;
  function turned(u) {
    let best = null;
    for (const foe of state.units) {
      if (!foe.alive || foe === u || foe.type === "Leader" || foe.owner !== u.owner || distance(foe.pos, u.pos) > (u.range || 1)) continue;
      const hit = blow(u, foe), dies = hit >= foe.health, back = !dies && distance(foe.pos, u.pos) <= (foe.range || 1) && !foe.statuses?.Stun ? blow(foe, u) : 0;
      const worth = (dies ? 3 + costOf(foe) * 3 : 0) + Math.min(hit, foe.health) + (back >= u.health ? 3 + costOf(u) * 3 : 0) + Math.min(back, u.health);
      if (!best || worth > best.worth) best = { foe, hit, back, worth };
    }
    return best || { foe: null, hit: combatDamageAfterReductions(attackValue(u), armourReduction(u)), back: 0 };
  }
  const previousEffect = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    const kind = effect?.kind;
    if (kind === "melt") { melt(target, card.name); return undefined; }
    if (kind === "white_heat") { target.keywords = { ...target.keywords, Haste: 1 }; log(`${target.name} gains Haste.`); return undefined; }
    if (kind === "turn_blade") {
      const t = turned(target);
      if (!t.foe) { log(`${card.name}: ${target.name} strikes itself.`); dealDamage(null, target, t.hit, `${card.name} damage`); }
      else {
        log(`${card.name}: ${target.name} attacks ${t.foe.name}.`);
        dealDamage(null, t.foe, t.hit, `${card.name} damage`);
        if (t.back && t.foe.alive && t.foe.health > 0) dealDamage(null, target, t.back, `${card.name} damage`);
      }
      cleanupDead(); return undefined;
    }
    return previousEffect.apply(this, arguments);
  };

  window.CornMelt = { version: VERSION, tuning, melt, melted, turned, hit };
})();
