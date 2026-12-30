// v0.212.0 — Ondine the duelist (the user's design, 30 Dec): she controls Units by fighting them herself.
//
//   Duelist       What her attacks damage loses 1 AP: at once if it is that Unit's own turn (once a turn, down to 0), or on its next
//                 turn if it is hers (the same mark as being Dragged, so the two never add up, and it keeps at least 1). Leaders don't.
//                 Her Shield covers only the side she faces: a tile next to her, three tiles 2 away. A Shield lent to her is the usual width.
//                 When her Reactive strikes she turns to face that Unit, and stays that way.
//                 Her Poison is a Unit's: it lasts 3 turns, where other Leaders' never wears off.
//   Reactive, First Strike, Poison (1) and Shield (1) are the ordinary keywords. First Strike means nothing she hits strikes back,
//   on her own attacks and on her Reactive ones; without it those strike backs cost her about 4 Health a game and killed her in 1 of 6.
// Loads before molten-king.js, whose blade goes through her Shield like any other. game.js calls struck() and turnTo() from resolveAttack. The bot reads straightAhead() and sideTowards() (strategist-bot.js).
(function () {
  "use strict";
  const her = window.LEADER_DB?.nereid_ondine;
  if (!her || typeof shieldReductionDetail !== "function") return;
  const isDuelist = (u) => !!u?.keywords?.Duelist && hasKeyword(u, "Duelist");

  her.keywords = { ...her.keywords, Reactive: 1, FirstStrike: 1, Poison: 1, Shield: 1, Duelist: 1 };
  her.text = her.text.replace("Ranged (2).", "Ranged (2). Reactive. First Strike. Poison (1), for 3 turns. Shield (1), only on the side she faces. Duelist: a Unit her attacks damage loses 1 AP, and her Reactive turns her to face the Unit she strikes.");
  const TEXT = "A Unit her attacks damage loses 1 AP: at once on its own turn (once a turn), or on its next turn if it is hers (then it keeps at least 1, and being Dragged as well takes no more). Her Shield covers only the side she faces, not three. When her Reactive strikes, she turns to face that Unit. Her Poison lasts 3 turns.";
  if (window.KEYWORD_DB) window.KEYWORD_DB.Duelist = { group: "Leader", text: TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Duelist = TEXT;

  // One side of the six: within 30 degrees of the way it faces, at any range. The same rule as Karzul's Molten Shield, so a tile
  // exactly between two sides counts for both.
  function straightAhead(defender, source, facing = defender.facing) {
    if (!defender?.pos || !source?.pos || sameHex(defender.pos, source.pos)) return false;
    const a = axialToPixel(defender.pos), b = axialToPixel(source.pos), f = axialToPixel(add(defender.pos, DIRECTIONS[((facing || 0) % 6 + 6) % 6]));
    const turn = Math.abs(Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(f.y - a.y, f.x - a.x)) % (Math.PI * 2);
    return Math.min(turn, Math.PI * 2 - turn) <= Math.PI / 6 + 1e-6;
  }
  // The side nearest `source`. Already facing it, or exactly between two sides of which this is one: no turn.
  function sideTowards(unit, source, facing = unit.facing) {
    if (straightAhead(unit, source, facing)) return facing;
    for (let d = 0; d < 6; d++) if (straightAhead(unit, source, d)) return d;
    return facing;
  }

  const previousShield = shieldReductionDetail;
  shieldReductionDetail = function (defender, source) {
    if (!isDuelist(defender) || !hasKeyword(defender, "Shield") || defender.statuses?.Melted) return previousShield.apply(this, arguments);
    const own = straightAhead(defender, source) ? rawKeywordValue(defender, "Shield") || 0 : 0;
    const aura = inFrontOf(defender, source) ? auraGrantedValue(defender, "Shield") || 0 : 0;
    const level = Math.max(own, aura);
    return { amount: level * SHIELD_BLOCK_PER_LEVEL, fromAura: level > 0 && aura >= level && own < level };
  };
  // Is her Shield one side wide just now? (Not while a wider one is lent to her.)
  const narrow = (u) => isDuelist(u) && hasKeyword(u, "Shield") && !(auraGrantedValue(u, "Shield") > 0);
  const previousPreview = previewForUnit;
  previewForUnit = function (unit) {
    const cache = previousPreview.apply(this, arguments);
    if (cache && unit?.pos && narrow(unit)) cache.shieldArc = [add(unit.pos, DIRECTIONS[((unit.facing || 0) % 6 + 6) % 6])].filter(isPlayableCell);
    return cache;
  };

  function turnTo(striker, target) {
    if (!isDuelist(striker)) return;
    const side = sideTowards(striker, target);
    if (side === striker.facing) return;
    striker.facing = side;
    log(`${striker.name} turns to face ${target.name}.`);
  }
  // Her attack did damage.
  function struck(striker, target) {
    if (!isDuelist(striker) || !target.alive || target.health <= 0 || target.type === "Leader") return;
    if (state.activePlayer !== target.owner) { target.statuses = { ...(target.statuses || {}), Dragged: { name: "Dragged", value: 1, duration: null } }; return; }
    const now = `${state.turnNumber}:${state.activePlayer}`;
    if (target.duelledV212 === now) return;
    target.duelledV212 = now;
    if (target.remainingAP > 0) { target.remainingAP -= 1; log(`${target.name} loses 1 AP to ${striker.name}'s blow.`); }
  }

  window.CornDuelist = { version: "0.213.0", isDuelist, straightAhead, sideTowards, narrow, turnTo, struck };
})();
