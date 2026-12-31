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

  // v0.199.1: buffs that end by themselves are kept in their own fields on the Unit, so they never
  // reached the badge or the previews: +X Attack this turn (Pounce, Blood Frenzy, Charged, Hydra
  // Frenzy) and the one-hit veils (Mirage Veil, Heat Haze; `mirage` marks those, the token draws
  // them with their own badge).
  function shortLived(unit) {
    const list = [];
    const surge = (Number(unit?.surgeV194) || 0) + (Number(unit?.frenzyV161) || 0), more = Number(unit?.frenzyExtraV161) || 0;
    if (surge || more) list.push({ from: "This turn only", attack: surge, health: 0, text: more ? `${more} more attack${more === 1 ? "" : "s"}` : "" });
    const heat = window.CornMoltenKing?.heatOf(unit) || 0; // v0.205.0 Karzul
    if (heat) list.push({ from: "King's Heat", attack: heat, health: 0, text: `${heat} burning tile${heat === 1 ? "" : "s"} next to him` });
    const shared = unit?.pos && unit.type !== "Leader" ? window.CornMoltenKing?.sharedHeat(unit) || 0 : 0; // v0.212: his Units on fire
    if (shared) list.push({ from: "King's Heat", attack: shared, health: 0, text: "while it stands on fire" });
    if (unit?.mirageVeilV160) list.push({ from: unit.mirageFromV199 || "Mirage Veil", attack: 0, health: 0, mirage: true, text: `the next damage it would take before ${unit.owner}'s next turn is ignored` });
    return list;
  }

  function summary(unit) {
    const list = (unit?.buffs || []).filter((b) => b && (b.attack || b.health || b.text)).concat(shortLived(unit));
    const attack = list.reduce((n, b) => n + (b.attack || 0), 0);
    const health = list.reduce((n, b) => n + (b.health || 0), 0);
    return { list, attack, health };
  }

  function describe(b) {
    const stats = [b.attack ? `+${b.attack} Attack` : "", b.health ? `+${b.health} Health` : ""].filter(Boolean).join(", ");
    return [stats, b.text].filter(Boolean).join("; ");
  }

  window.CornBuffs = { version: "0.216.0", note, summary, describe };
})();
