// v0.158.8 — buffs from allies are remembered on the Unit, so they can be shown on its token and
// in its card preview (playtest: "the buff he applied should show on the buffed card same way debuff
// and artefact would, but slightly different as it is from another creature/spell allied").
//
// unit.buffs = [{ from, attack, health, text }]: one entry per source, summed if the same source
// buffs it again. Only buffs from another source are kept (Warcry, buff spells, Leader bonuses);
// a Unit's own growth (Slayer, Soulfeed, Empower) is not a buff from an ally.
(function () {
  "use strict";

  function note(unit, from, change) {
    if (!unit || !from) return;
    const attack = Number(change?.attack) || 0;
    const health = Number(change?.health) || 0;
    const text = change?.text || "";
    if (!attack && !health && !text) return;
    unit.buffs = Array.isArray(unit.buffs) ? unit.buffs : [];
    const same = unit.buffs.find((b) => b.from === from);
    if (same) {
      same.attack = (same.attack || 0) + attack;
      same.health = (same.health || 0) + health;
      if (text && !(same.text || "").includes(text)) same.text = same.text ? `${same.text}; ${text}` : text;
    } else {
      unit.buffs.push({ from, attack, health, text });
    }
  }

  function leaderName(owner) {
    const lead = typeof state !== "undefined" && state?.units?.find((u) => u.alive && u.owner === owner && u.type === "Leader");
    return lead ? lead.name : "your Leader";
  }

  // Leader bonuses on entering play (Imperial Guard, Tide Surge, Ambush, Pyre Legion, Skyhost,
  // Treetop Watch) all change the new Unit inside makeUnitFromCard: whatever it has above the
  // printed card came from the Leader. This wrapper is loaded after all of those.
  if (typeof makeUnitFromCard === "function") {
    const previousMake = makeUnitFromCard;
    makeUnitFromCard = function (card, owner) {
      const unit = previousMake.apply(this, arguments);
      if (unit && unit.type !== "Leader" && card && card.type !== "Leader") {
        const attack = (Number(unit.attack) || 0) - (Number(card.attack) || 0);
        const health = (Number(unit.maxHealth) || 0) - (Number(card.health) || 0);
        if (attack > 0 || health > 0) {
          note(unit, leaderName(owner), { attack: Math.max(0, attack), health: Math.max(0, health) });
        }
      }
      return unit;
    };
  }

  function summary(unit) {
    const list = (unit?.buffs || []).filter((b) => b && (b.attack || b.health || b.text));
    const attack = list.reduce((n, b) => n + (b.attack || 0), 0);
    const health = list.reduce((n, b) => n + (b.health || 0), 0);
    return { list, attack, health };
  }

  function describe(b) {
    const stats = [b.attack ? `+${b.attack} Attack` : "", b.health ? `+${b.health} Health` : ""].filter(Boolean).join(", ");
    return [stats, b.text].filter(Boolean).join("; ");
  }

  window.CornBuffs = { version: "0.158.8", note, summary, describe };
})();
