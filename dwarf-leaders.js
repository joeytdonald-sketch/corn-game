// v0.197: two more Dwarf Leaders, both the user's own designs (docs/dwarves_design.md has them word for word), with 15 cards.
//
// Magda, Stonecaller (Castellan Creator until v0.216: the user wanted her "more geomancer"). Terraform is called Raise, Level is
// called Sunder and a Watchtower is a Stone Spire on screen; in the code they keep their first names, so saved games still work.
//   "Allied units on mountain tiles gain +2/+2"   Castellan. Her Units can also climb Mountains, or the bonus would never be used.
//   "Terraform: transform a tile … Range+3"       A Watchtower: a Mountain anyone can climb, +3 Range for whoever stands on it.
//   v0.217 Shift (the user's yes, 31 Dec 2026)     slides a Mountain or Stone Spire one tile, with her own piece on it.
//   "Level: turn a tile barren. Deal 3 Dmg …"     3 damage to each enemy on the tile or next to it; it also brings a Watchtower down.
// Skidbladnir, Hero's Blessing
//   "This Unit is also an equipment"              His piece and his wearer's are one piece on the board (type Leader) while he is
//                                                 worn. unit.wornV197 = { unit: the wearer as it was, hp, max: its own Health,
//                                                 base: what he is without it, given: what the pair started with, last: his Health }.
//   Health                                        He takes half of what his wearer takes, rounded down.
//   "gain a Legend Token … 15 Tokens, you win"    Also one for each enemy Unit his wearer destroys. Kept in keywords.Legend.
//
// Loads after cards-v0194.js, so that its rules sit outside all the others'.
(function () {
  "use strict";

  const D = window.CornDwarves, helpers = window.CornNewCards, addCard = window.CornExpansionCards?.addCard, db = window.CARD_DB;
  if (!D || !helpers || !addCard || !db || !window.DECK_DB || !window.LEADER_DB) return;
  const F = "Dwarves";
  const tuning = {
    peak: 1, towerRange: 2, reach: 3, level: 1,          // Magda (v0.203: with +2/+2, +3 Range and 3 damage she lost none of her first 35 games)
    attack: 2, health: 2, plate: 2, legend: 16           // Skidbladnir (v0.203: with 15 Tokens he scored 73%, with 17 39%, with 20 41%)
  };

  // ---- cards ---------------------------------------------------------------------------------------------------------------
  const U = (archetype, id, name, cost, attack, health, move, keywords, text, flavour, extra = {}) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Unit", cost, attack, health, move, range: keywords.Ranged || 1, keywords, text, flavour, ...extra
  });
  const S = (archetype, id, name, cost, target, effect, text, flavour, extra = {}) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Spell", cost, target, effect, text, flavour, ...extra
  });
  const A = (archetype, id, name, cost, grants, text, flavour) => ({
    id: `dwarf_${id}`, name, faction: F, archetype, type: "Artifact", cost, target: "ally", grants: { attack: 0, health: 0, move: 0, keywords: {}, ...grants }, text, flavour
  });
  const CARDS = [
    // ---- the heights: Mountains ------------------------------------------------------------------------------------------------
    U("heights", "summit_sentry", "Summit Sentry", 2, 1, 4, 2, { Taunt: 1, Stonewalk: 1 }, "Taunt. Stonewalk.", "He says he can see your house from here. He is not being friendly."),
    U("heights", "cliff_crossbow", "Cliff Crossbow", 3, 2, 3, 2, { Ranged: 2, Stonewalk: 1, Perch: 1 }, "Ranged (2). Stonewalk. Perch.", "Aim down. Allow for wind. Allow for regret."),
    U("heights", "quarry_foreman", "Quarry Foreman", 3, 2, 4, 2, { Cragcall: 1, Stonewalk: 1 }, "Cragcall. Stonewalk.", "\"There was no mountain there yesterday.\" \"No. You're welcome.\""),
    U("heights", "ridge_thane", "Thane of the High Ridge", 5, 4, 6, 2, { Plate: 2, Stonewalk: 1, Perch: 1 }, "Plate (2). Stonewalk. Perch.", "The mountain has a top because she needed somewhere to stand."),
    S("heights", "raise_the_foothills", "Raise the Foothills", 2, "ally", { kind: "dwarf_foothills", amount: 2, draw: 1 }, "Raise Mountains on up to 2 empty tiles next to target allied Unit. Draw 1.", "They are only small ones. Give them time."),
    S("heights", "high_ground", "The High Ground", 3, "ally", { kind: "dwarf_highground", amount: 1, bonus: 3 }, "Target your Leader. Each of your Units gains Plate (1), or Plate (3) if it is on a Mountain.", "Half of winning is standing in the right place. The other half is having got there first.", { leaderOnlyV161: true }),
    S("heights", "bring_down_the_mountain", "Bring Down the Mountain", 6, "ally", { kind: "dwarf_collapse", amount: 2, bonus: 2, most: 6 }, "Saga. Target your Leader. Every Mountain next to an enemy falls. Each enemy takes 2 damage, and 2 more for each Mountain that fell next to it (6 at most).", "She had spent four hundred years putting it up. It took one word to change her mind.", { leaderOnlyV161: true, keywords: { Saga: 1 } }),
    A("heights", "climbing_irons", "Climbing Irons", 1, { health: 1, keywords: { Stonewalk: 1, Perch: 1 } }, "Equipped Unit gains +1 Health, Stonewalk and Perch.", "Left foot, right foot, do not look at either foot."),
    // ---- the saga: heroes who are good to lose ------------------------------------------------------------------------------------
    U("saga", "glory_seeker", "Glory-Seeker", 1, 2, 1, 2, { Haste: 1 }, "Haste.", "She has already written the song. It only needs an ending."),
    U("saga", "old_campaigner", "Old Campaigner", 2, 2, 3, 2, { Bequest: 1 }, "Bequest (1): when it dies, your Unit nearest to it gains +1 Attack and +1 Health.", "He has left everything to whoever is standing closest. It is mostly socks."),
    U("saga", "shield_sister", "Shield-Sister of the Long Table", 4, 3, 4, 2, { Plate: 1, Bequest: 2 }, "Plate (1). Bequest (2): when it dies, your Unit nearest to it gains +2 Attack and +2 Health.", "There is a chair kept empty at the long table. She has been eyeing it for years."),
    U("saga", "unsung_champion", "The Unsung Champion", 4, 3, 5, 2, { SlayerAttack: 1 }, "Slayer: when it kills, it gains +1 Attack and +1 Health for good.", "Eleven battles, not one verse. He has started bringing his own bard."),
    S("saga", "a_good_death", "A Good Death", 1, "ally", { kind: "dwarf_gooddeath", amount: 3, draw: 1 }, "Destroy target allied Unit, or the Unit wearing your Leader. Each enemy next to it takes 3 damage. Draw 1.", "Not a quiet one. Quiet ones do not rhyme with anything.", { orWearerV197: true }),
    S("saga", "song_of_nine_doors", "Song of the Nine Doors", 1, "ally", { kind: "dwarf_song", amount: 1 }, "Target allied Unit gains +1 Attack and 1 AP.", "Every door has a verse. Nobody has ever stayed seated past the fourth."),
    S("saga", "one_more_verse", "One More Verse", 2, "ally", { kind: "dwarf_verse", draw: 1 }, "Target your Leader. The last of your Units to die returns to your hand. If none has, draw 1.", "The bard was told to stop. The dead insisted.", { leaderOnlyV161: true })
  ];
  for (const card of CARDS) addCard(card, "dwarves-v0.197");

  const KEYWORDS = {
    Mountainhold: ["Leader", `Your Units (and she) can walk onto Mountains for 1 AP, and your Units have +${tuning.peak} Attack and +${tuning.peak} Health while they stand on one.`],
    Terraform: ["Leader", `Once a turn, for 1 AP, within 3 of her or of a Stone Spire one of your Units holds: Raise, Sunder or Shift. Raise calls a Stone Spire out of the ground. It counts as a Mountain, any piece can climb it for 1 AP, and whoever stands on it has +${tuning.towerRange} Range.`],
    Level: ["Leader", `Once a turn, for 1 AP, within 3 of her or of a Stone Spire one of your Units holds: Raise, Sunder or Shift. Sunder breaks a tile flat (Mountains, Stone Spires, Forest and Flames go) and deals ${tuning.level} damage to each enemy on it or next to it.`],
    ShiftStone: ["Leader", "Once a turn, for 1 AP, within 3 of her or of a Stone Spire one of your Units holds: Raise, Sunder or Shift. Shift slides a Mountain or Stone Spire one tile onto open ground. Your piece standing on it rides along and spends no AP. It can't slide with an enemy on it, or onto Water, a Mana Well, a building, a player zone or another piece."],
    HeroBlessing: ["Leader", "Once a turn, for free, any of your Units on the board can wear him and they become one piece: +2 Attack, +2 Health, +2 Plate (renewed each turn), Haste, Stonewalk, Double Strike and Cleave. He takes half the damage his wearer takes, rounded down, so 1 damage does nothing to him. If the wearer dies, he passes to your nearest Unit. With no Unit left he lies where he fell, can't move, and can be attacked."],
    LivingLegend: ["Leader", `He gains a Legend Token when his wearer dies and for each enemy Unit his wearer destroys. With ${tuning.legend} you win the game.`],
    Legend: ["Leader", `Legend Tokens. With ${tuning.legend} of them, Skidbladnir's side wins the game.`],
    DoubleStrike: ["Combat", "Each attack hits twice. The enemy strikes back once, after the second hit."],
    Bequest: ["Dwarves", "Bequest (X): when it dies, your Unit nearest to it gains +X Attack and +X Health."]
  };
  const LABELS = { Mountainhold: "Mountain Hold", HeroBlessing: "Hero's Blessing", LivingLegend: "Living Legend", Terraform: "Raise", Level: "Sunder", ShiftStone: "Shift", Legend: "Legend Tokens", DoubleStrike: "Double Strike" };
  // The words in card text that show the rule when hovered, where they differ from the keyword's own name.
  const WORDS = { Mountainhold: ["Mountain Hold"], Terraform: ["Stone Spire"], Level: ["Sunder"], ShiftStone: ["Shift"] };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text, ...(LABELS[name] ? { label: LABELS[name] } : {}), ...(WORDS[name] ? { words: WORDS[name] } : {}) };
    if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES[name] = text;
  }

  // ---- the Leaders -----------------------------------------------------------------------------------------------------------
  const MAGDA = {
    id: "dwarf_magda", faction: F, archetype: "heights", name: "Magda, Stonecaller", type: "Leader", attack: 2, health: 12, move: 2, range: 1,
    keywords: { SpellWard: 1, Plate: 1, Mountainhold: 1, Terraform: 1, Level: 1, ShiftStone: 1 },
    text: `Spell Ward. Plate (1). Mountain Hold: your Units can walk on Mountains, and have +${tuning.peak}/+${tuning.peak} while on one. Once a turn (1 AP, within 3 of her or of a Stone Spire you hold): Raise calls up a Stone Spire, a Mountain anyone can climb that gives +${tuning.towerRange} Range; Sunder breaks a tile flat and deals ${tuning.level} damage to each enemy on it or next to it; or Shift slides a Mountain or Stone Spire one tile, with your piece on it.`,
    flavour: "Other queens inherit their mountains. Hers come when they are called."
  };
  const SKID = {
    id: "dwarf_skidbladnir", faction: F, archetype: "saga", name: "Skidbladnir, Hero's Blessing", type: "Leader", attack: 1, health: 15, move: 0, range: 1,
    keywords: { SpellWard: 1, Plate: 2, HeroBlessing: 1, LivingLegend: 1 },
    text: `Spell Ward. Plate (2). Hero's Blessing (free, once a turn): any of your Units wears him and they fight as one, with +2/+2, +2 Plate, Haste, Stonewalk, Double Strike and Cleave. He takes half the damage his wearer takes, rounded down. When the wearer dies he passes to your nearest Unit. Living Legend: a Legend Token when his wearer dies or destroys an enemy Unit; ${tuning.legend} win the game.`,
    flavour: "He was a ship, once, and then a sword, and then a coat. He has never once been out of a story."
  };
  for (const L of [MAGDA, SKID]) {
    const art = helpers.placeholderArt(L), picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
    const vanity = { frame: "Leader", texture: "dwarves", watermark: F };
    helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
    const entry = { ...L, cardId: L.id, artist: "Placeholder", placeholderArt: true, archived: false };
    helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
    helpers.lockPicture(entry, ["vanity"], vanity);
    window.LEADER_DB[L.id] = entry;
    if (Array.isArray(window.CornRoster?.playable) && !window.CornRoster.playable.includes(L.id)) window.CornRoster.playable.push(L.id);
  }

  // ---- decks ----------------------------------------------------------------------------------------------------------------
  const x = (n, list) => list.split(" ").flatMap((id) => Array(n).fill(`dwarf_${id}`));
  const DECKS = {
    [MAGDA.id]: [
      ...x(2, "tunnel_scout cog_hound bellows_apprentice climbing_irons quick_rivets gate_warden summit_sentry hammer_thane raise_the_foothills long_ledger"),
      ...x(2, "cliff_crossbow quarry_foreman tunnel_fighter bolt_thrower high_ground cave_in halls_guardian forge_priest ridge_thane"),
      ...x(1, "anvil_smith well_miner oathkeeper iron_ram master_builder steam_behemoth deep_thane iron_ancestor shatterplate settle_the_score bring_down_the_mountain kings_coat")
    ],
    [SKID.id]: [
      ...x(2, "cog_hound glory_seeker tunnel_scout quick_rivets a_good_death song_of_nine_doors old_campaigner hammer_thane reckoner tinkerer one_more_verse long_ledger"),
      ...x(2, "tunnel_fighter iron_ram cave_in unsung_champion shield_sister oathkeeper forge_priest"),
      ...x(1, "gate_warden well_miner master_builder halls_guardian deep_thane iron_ancestor steam_behemoth settle_the_score hammer_and_tongs shatterplate rune_axe kings_coat")
    ]
  };
  for (const L of [MAGDA, SKID]) {
    const cards = DECKS[L.id];
    window.DECK_DB[`leader_${L.id}`] = { id: `leader_${L.id}`, name: `${L.name.split(",")[0]} deck`, faction: F, leader: L.id, targetSize: cards.length, cardIds: cards, leaderDeck: true, notes: `Built around ${L.name}: ${L.text}` };
    if (window.CornLeaderDecks?.decks) window.CornLeaderDecks.decks[L.id] = cards;
  }
  Object.assign((window.CornLeaders?.ARCHETYPES || {})[F] || {}, {
    heights: { name: "Heights", leader: MAGDA.id, text: "Take the Mountains, call up your own, and shoot down from them. Break the ground under whatever gets close." },
    saga: { name: "Saga", leader: SKID.id, text: "One hero at a time carries your Leader into the fight. Win it, or die well: both make the legend longer." }
  });

  // ---- helpers ----------------------------------------------------------------------------------------------------------------
  const live = () => typeof state !== "undefined" && state && Array.isArray(state.units);
  const guard = (what, fn) => { try { return fn(); } catch (error) { console.warn(`Dwarf Leaders ${what}:`, error); return undefined; } };
  const kw = (u, name) => (u?.keywords?.[name] && hasKeyword(u, name) ? Number(keywordValue(u, name, 1)) || 1 : 0);
  const at = (h) => key(h.q, h.r);
  const mineOf = (owner) => state.units.filter((u) => u.alive && u.owner === owner);
  const foesOf = (owner) => state.units.filter((u) => u.alive && isFoe(u.owner, owner));
  const turnNow = () => `${state.turnNumber}:${state.activePlayer}`;
  const leadWith = (owner, name) => state.units.some((u) => u.type === "Leader" && u.owner === owner && u.alive && u.keywords?.[name] && hasKeyword(u, name));
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

  // ---- Magda: Mountains and Watchtowers -----------------------------------------------------------------------------------------
  const isTower = (h) => !!h && !!state.towersV197?.[at(h)] && terrainAt(h) === Terrain.MOUNTAIN;
  const climbs = (u) => !!u && live() && leadWith(u.owner, "Mountainhold"); // her aura lets this piece onto Mountains
  const onPeak = (u) => u.type === "Unit" && terrainAt(u.pos) === Terrain.MOUNTAIN && climbs(u);
  const previousMovementCost = movementCost;
  movementCost = function (unit, dest) {
    const cost = previousMovementCost.apply(this, arguments);
    return cost === Infinity && unit && dest && terrainAt(dest) === Terrain.MOUNTAIN && (isTower(dest) || climbs(unit)) ? 1 : cost;
  };
  const previousAttackValue = attackValue;
  attackValue = function (unit) {
    const value = previousAttackValue.apply(this, arguments);
    return value > 0 && unit?.pos && live() && onPeak(unit) ? value + tuning.peak : value;
  };
  // Health and Range are numbers on the piece, so they are put on when it steps up and taken off when it steps down.
  function footing(u) {
    const up = u.alive && u.health > 0 && onPeak(u) ? tuning.peak : 0, had = u.peakV197 || 0;
    if (up !== had) {
      u.maxHealth += up - had;
      u.health = up > had ? u.health + up - had : Math.min(u.health, Math.max(1, u.health + up - had)); // stepping down never kills
      if (up) u.peakV197 = up; else delete u.peakV197;
    }
    const far = u.alive && isTower(u.pos) ? tuning.towerRange : 0, was = u.towerV197 || 0;
    if (far !== was) {
      u.range += far - was;
      if (far) u.towerV197 = far; else delete u.towerV197;
    }
  }
  function settleGround() {
    if (!live()) return;
    if (!state.towersV197 && !state.units.some((u) => u.peakV197 || u.towerV197 || (u.type === "Leader" && u.keywords?.Mountainhold))) return;
    for (const u of state.units) if (u.alive || u.peakV197 || u.towerV197) footing(u);
  }

  const seatsIn = () => Object.keys(state.players || {});
  const wellAt = (h) => { try { return v061IsManaWell(h); } catch { return false; } };
  const builtOn = (h) => { try { return !!buildingAt?.(h); } catch { return false; } };
  const inZone = (h) => seatsIn().some((p) => { try { return isPlayerZone(h, p); } catch { return false; } });
  const wet = (h) => terrainAt(h) === Terrain.WATER || terrainAt(h) === Terrain.FLOOD;
  // From where she stands, or from any Watchtower one of her side's pieces holds: the castle grows outwards.
  function inReach(lead) {
    const from = [lead.pos, ...state.units.filter((u) => u.alive && u.owner === lead.owner && u !== lead && isTower(u.pos)).map((u) => u.pos)];
    return allCells().filter((h) => isPlayableCell(h) && from.some((p) => distance(h, p) <= tuning.reach));
  }
  const towerSpots = (lead) => inReach(lead).filter((h) => {
    if (isTower(h) || wet(h) || wellAt(h) || builtOn(h) || inZone(h)) return false;
    const on = state.units.find((u) => u.alive && sameHex(u.pos, h));
    return !on || (on.owner === lead.owner && !on.keywords?.Dragon); // v0.198: no Watchtower carries a Dragon
  });
  const levelSpots = (lead) => inReach(lead).filter((h) => !sameHex(h, lead.pos));
  const levelHits = (h, owner) => foesOf(owner).filter((u) => distance(u.pos, h) <= 1);
  function raiseTower(lead, h) {
    const k = at(h);
    if (state.floodBaseTerrain) delete state.floodBaseTerrain[k];
    if (state.flames) delete state.flames[k];
    state.terrain[k] = Terrain.MOUNTAIN;
    (state.towersV197 ||= {})[k] = 1;
    log(`${lead.name} raises a Stone Spire at (${h.q},${h.r}).`);
  }
  function flatten(h) {
    const k = at(h), was = terrainAt(h);
    if (state.towersV197) delete state.towersV197[k];
    if (state.flames) delete state.flames[k];
    if (was === Terrain.MOUNTAIN || was === Terrain.FOREST) state.terrain[k] = Terrain.PLAINS;
  }
  function level(lead, h) {
    const hit = levelHits(h, lead.owner);
    flatten(h);
    log(`${lead.name} sunders (${h.q},${h.r}).`);
    settleGround();
    for (const u of hit) dealDamage(null, u, tuning.level, "Sunder damage");
  }
  // v0.217 Shift: a Mountain or Stone Spire within reach slides one tile onto open ground; her own piece on it rides along.
  // In 144 trial games she won 49% of the decided ones with it and 44% without.
  const pieceOn = (h) => state.units.find((u) => u.alive && sameHex(u.pos, h));
  const canShift = (lead, from) => terrainAt(from) === Terrain.MOUNTAIN && !builtOn(from) && (pieceOn(from)?.owner ?? lead.owner) === lead.owner;
  const shiftTo = (lead, from) => (!canShift(lead, from) ? [] : neighbors(from).filter((h) => isPlayableCell(h) && terrainAt(h) !== Terrain.MOUNTAIN && !wet(h) && !wellAt(h) && !builtOn(h) && !inZone(h) && !pieceOn(h)));
  function shift(lead, from, to) {
    const tower = isTower(from), rider = pieceOn(from), k = at(to);
    flatten(from);
    if (state.floodBaseTerrain) delete state.floodBaseTerrain[k];
    if (state.flames) delete state.flames[k];
    state.terrain[k] = Terrain.MOUNTAIN;
    if (tower) (state.towersV197 ||= {})[k] = 1;
    if (rider) rider.pos = { ...to };
    state.shiftV217 = { n: (state.shiftV217?.n || 0) + 1, from: { ...from }, to: { ...to } }; // what the slide on the board is drawn from
    log(`${lead.name} shifts a ${tower ? "Stone Spire" : "Mountain"} from (${from.q},${from.r}) to (${to.q},${to.r})${rider ? `, with ${rider === lead ? "herself" : rider.name} on it` : ""}.`);
    settleGround();
  }
  const BUILD_MODE = "castellan_v197", CHOOSE_MODE = "castellan_choice_v197", SHIFT_MODE = "castellan_shift_v217";
  const person = () => !window.CORN_TRIAL_RUN && !(typeof v058IsBotTurn === "function" && v058IsBotTurn());
  function buildBlocker(unit) {
    if (!unit?.alive || unit.owner !== state.activePlayer || !unit.keywords?.Terraform) return "no";
    if (isSilenced(unit)) return `${unit.name} is Silenced and cannot call the stone.`;
    if (unit.statuses?.Stun) return `${unit.name} is Stunned.`;
    if (unit.builtV197 === turnNow()) return "She has already called the stone this turn.";
    if ((unit.remainingAP || 0) < 1) return "Raise, Sunder and Shift need 1 AP.";
    return "";
  }
  function build(unit, h, what) {
    unit.remainingAP -= 1;
    unit.builtV197 = turnNow();
    if (what?.shift) shift(unit, h, what.shift); else if (what === "tower") raiseTower(unit, h); else level(unit, h);
    cleanupDead();
  }
  // The bot only looks at tiles where the choice could matter; people may pick any.
  function buildSpots(unit) {
    const towers = towerSpots(unit), levels = levelSpots(unit);
    let list = [...levels, ...towers.filter((h) => sameHex(h, unit.pos))];
    if (person() && !list.some((h) => sameHex(h, unit.pos)) && shiftTo(unit, unit.pos).length) list.push({ ...unit.pos }); // the Stone Spire she stands on
    if (window.CORN_TRIAL_RUN) {
      const mine = mineOf(unit.owner), foes = foesOf(unit.owner);
      const worth = (h) => {
        const hit = levelHits(h, unit.owner);
        const blow = hit.reduce((n, u) => n + (u.type === "Leader" ? 4 : u.health <= tuning.level ? 5 : 2), 0) + (isTower(h) && hit.some((u) => sameHex(u.pos, h)) ? 3 : 0);
        const near = towers.some((t) => sameHex(t, h)) ? mine.filter((u) => u !== unit && distance(u.pos, h) <= 1 && u.attack > 0).length : 0;
        const view = near ? 2 + Math.min(2, near) * 0.5 - Math.abs(3 - Math.min(9, ...foes.map((u) => distance(u.pos, h)))) * 0.4 : 0;
        // a ride towards the enemy for one of hers: worth most when it brings an enemy into its Range
        const rider = mine.find((u) => sameHex(u.pos, h)), gap = (p) => Math.min(99, ...foes.map((f) => distance(p, f.pos)));
        const ride = rider && rider.attack > 0 ? Math.max(0, ...shiftTo(unit, h).map((t) => (gap(t) < gap(h) ? 2 + (gap(h) > rider.range && gap(t) <= rider.range ? 3 : 0) : 0))) : 0;
        return Math.max(blow, view, ride);
      };
      list = list.map((h) => [worth(h), h]).filter(([w]) => w > 0).sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, h]) => h);
    }
    return list;
  }
  let aimCache = null, chosen = null;
  function beginBuild(unit) {
    const blocker = buildBlocker(unit);
    if (blocker) { setMessage(blocker); return render(); }
    const spots = buildSpots(unit);
    mode = BUILD_MODE;
    aimCache = { ...emptyLegalCache(), spellRange: spots, spellTileTargets: spots };
    legalCache = aimCache;
    setMessage(`${unit.name}: choose a tile, then Raise, Sunder or Shift it.`);
    render();
  }
  // The second click: the tile again raises the Watchtower, Magda herself levels it, and for a bot a tile beside it slides it there.
  // People get buttons; theirs for Shift asks for the tile in a step of its own, so no stray click moves a Mountain.
  function beginChoice(unit, h) {
    const canTower = towerSpots(unit).some((t) => sameHex(t, h)), canLevel = !sameHex(h, unit.pos);
    let slides = person() ? [] : shiftTo(unit, h);
    if (window.CORN_TRIAL_RUN && slides.length) { // the bot weighs the two best rides only
      const foes = foesOf(unit.owner), gap = (p) => Math.min(99, ...foes.map((f) => distance(p, f.pos)));
      slides = pieceOn(h) ? slides.filter((t) => gap(t) < gap(h)).sort((a, b) => gap(a) - gap(b)).slice(0, 2) : [];
    }
    if (window.CORN_TRIAL_RUN && canLevel && !canTower && !slides.length && !levelHits(h, unit.owner).length) { mode = "unit"; return render(); }
    chosen = { ...h };
    mode = CHOOSE_MODE;
    const spots = [...(canTower ? [{ ...h }] : []), ...(canLevel ? [{ ...unit.pos }] : []), ...slides];
    aimCache = { ...emptyLegalCache(), spellRange: spots, spellTileTargets: spots };
    legalCache = aimCache;
    setMessage(`${unit.name}: Raise, Sunder or Shift this tile?`);
    render();
  }
  function beginShift(unit, h) {
    const spots = shiftTo(unit, h), rider = pieceOn(h);
    if (buildBlocker(unit) || !spots.length) return;
    chosen = { ...h };
    mode = SHIFT_MODE;
    aimCache = { ...emptyLegalCache(), spellRange: spots, spellTileTargets: spots };
    legalCache = aimCache;
    setMessage(`Choose the lit tile the ${isTower(h) ? "Stone Spire" : "Mountain"} slides onto${rider ? `, with ${rider.name.split(",")[0]} on it` : ""}.`);
    render();
  }

  // ---- Skidbladnir: wearing him ------------------------------------------------------------------------------------------------------
  const isSkid = (u) => u?.type === "Leader" && !!u.keywords?.HeroBlessing;
  const wearerOf = (u) => u?.wornV197?.unit || null;
  const called = (lead) => (lead.wornV197?.base.name || lead.name).split(",")[0]; // "Skidbladnir", worn or not
  const clearGround = (u) => { // take off what the tile gives, to put it back on whoever stands there next
    if (u.peakV197) { u.maxHealth -= u.peakV197; u.health = Math.min(u.health, Math.max(1, u.health - u.peakV197)); delete u.peakV197; }
    if (u.towerV197) { u.range -= u.towerV197; delete u.towerV197; }
  };
  const GIFTS = { Haste: 1, Stonewalk: 1, DoubleStrike: 1, Cleave: 1 };
  const own = (o) => JSON.parse(JSON.stringify(o));
  function wear(lead, unit) {
    clearGround(lead); clearGround(unit);
    state.units.splice(state.units.indexOf(unit), 1);
    const base = {
      name: lead.name, attack: lead.attack, move: lead.move, range: lead.range, keywords: own(lead.keywords), statuses: own(lead.statuses || {}),
      artifacts: [...(lead.artifacts || [])], artifactCardIds: [...(lead.artifactCardIds || [])]
    };
    lead.name = `${unit.name} & ${lead.name.split(",")[0]}`; // the hero fights; the Leader is what he wears
    lead.pos = { ...unit.pos };
    lead.facing = unit.facing;
    const gift = lead.wearGiftV199 || {}; // Harvest Run Oaths: what he passes on to whoever wears him
    lead.attack = unit.attack + tuning.attack + (gift.attack || 0);
    lead.move = unit.move + (gift.move || 0);
    lead.range = unit.range + (gift.range || 0);
    lead.remainingAP = unit.remainingAP;
    lead.attacksMade = unit.attacksMade;
    lead.expended = unit.expended;
    const merged = own(base.keywords);
    delete merged.Plate;
    for (const [k, v] of Object.entries({ ...unit.keywords, ...GIFTS })) merged[k] = Math.max(Number(merged[k]) || 0, Number(v) || 0, Number(unit.keywords[k]) || 0) || v;
    merged.Plate = Math.min(D.tuning.cap, D.plateOf(unit) + tuning.plate);
    lead.keywords = merged;
    lead.statuses = { ...own(unit.statuses || {}), ...base.statuses };
    lead.artifacts = [...base.artifacts, ...(unit.artifacts || [])];
    lead.artifactCardIds = [...base.artifactCardIds, ...(unit.artifactCardIds || [])];
    lead.wornV197 = {
      unit, base, hp: unit.health + tuning.health, max: unit.maxHealth + tuning.health, last: lead.health, lastMax: lead.maxHealth,
      given: { attack: lead.attack, move: lead.move, range: lead.range, keywords: own(merged) }
    };
    settleGround();
  }
  // The pair comes apart: whatever the piece gained or lost while they were one belongs to the wearer.
  function takeOff(lead) {
    clearGround(lead);
    const w = lead.wornV197, { unit, base, given } = w;
    unit.pos = { ...lead.pos };
    unit.facing = lead.facing;
    unit.remainingAP = lead.remainingAP;
    unit.attacksMade = lead.attacksMade;
    unit.expended = lead.expended;
    unit.attack = Math.max(0, unit.attack + lead.attack - given.attack);
    unit.move = Math.max(0, unit.move + lead.move - given.move);
    unit.range = Math.max(1, unit.range + lead.range - given.range);
    unit.maxHealth = Math.max(1, w.max - tuning.health);
    unit.health = w.hp <= 0 ? 0 : Math.min(unit.maxHealth, Math.max(1, w.hp - tuning.health));
    for (const [k, v] of Object.entries(lead.keywords)) if (k !== "Plate" && k !== "Legend" && given.keywords[k] !== v) unit.keywords[k] = v;
    for (const k of Object.keys(given.keywords)) if (!(k in lead.keywords) && k !== "Plate") delete unit.keywords[k];
    D.setPlate(unit, D.plateOf(lead) - tuning.plate);
    unit.statuses = {};
    for (const [k, v] of Object.entries(lead.statuses || {})) if (!(k in base.statuses)) unit.statuses[k] = v;
    unit.artifacts = lead.artifacts.slice(base.artifacts.length);
    unit.artifactCardIds = lead.artifactCardIds.slice(base.artifactCardIds.length);
    const legend = lead.keywords.Legend;
    lead.keywords = base.keywords;
    if (legend) lead.keywords.Legend = legend;
    for (const k of Object.keys(base.statuses)) if (!lead.statuses?.[k]) delete base.statuses[k];
    lead.statuses = base.statuses;
    lead.artifacts = base.artifacts;
    lead.artifactCardIds = base.artifactCardIds;
    lead.name = base.name; lead.attack = base.attack; lead.move = base.move; lead.range = base.range;
    lead.remainingAP = 0;
    delete lead.wornV197;
    state.units.push(unit);
    return unit;
  }
  const shareOf = (n) => Math.floor(n / 2); // his part of one hit on his wearer (rounded up until 27 Dec: many small hits wore him down)
  // Health that changed without going through dealDamage or healUnit (upkeep, buffs, an Artifact's +1).
  function reconcile(lead) {
    const w = lead.wornV197;
    if (!w) return;
    if (lead.maxHealth !== w.lastMax) { // more Health for the pair is the wearer's
      const more = lead.maxHealth - w.lastMax;
      lead.maxHealth = w.lastMax;
      lead.health -= more;
      w.max += more;
      w.hp += more;
    }
    const lost = w.last - lead.health;
    if (lost > 0) { lead.health = w.last - shareOf(lost); w.hp -= lost; } else if (lost < 0) w.hp = Math.min(w.max, w.hp - lost);
    w.last = lead.health;
  }
  const nearestTo = (h, list) => list.sort((a, b) => (b.attack > 0 && b.move > 0) - (a.attack > 0 && a.move > 0) || distance(a.pos, h) - distance(b.pos, h) || b.health - a.health || (a.id < b.id ? -1 : 1))[0];
  const legendOf = (u) => Number(u?.keywords?.Legend) || 0;
  function addLegend(lead, n, why) {
    if (!n || state.winner || !lead.keywords?.LivingLegend) return;
    lead.keywords.Legend = legendOf(lead) + n;
    log(`${why}: ${called(lead)} gains ${plural(n, "Legend Token")} (${Math.min(tuning.legend, legendOf(lead))} of ${tuning.legend}).`);
    if (legendOf(lead) < tuning.legend) return;
    const owner = lead.owner;
    log(`${called(lead)}'s legend is complete. ${owner} wins!`);
    // v0.199: in a Harvest Run the last verse brings the boss down, so its ending plays as it should.
    for (const u of state.units) if (u.alive && u.rlBoss && isFoe(u.owner, owner)) { u.health = 0; u.alive = false; log(`${u.name} falls to the last verse.`); }
    if (typeof msIsMulti === "function" && msIsMulti()) {
      for (const seat of seatsIn()) if (isFoe(seat, owner)) msEliminate(seat, "the legend is complete");
      msCheckLastStanding([]);
    }
    state.winner ||= owner;
    setMessage(`GAME WON — ${state.winner} wins!`);
    if (!window.CORN_TRIAL_RUN && typeof v027ShowTurnBanner === "function") v027ShowTurnBanner(`${state.winner} wins!`);
  }
  let fight = null; // { worn: Map(piece → its wearer's id at the start), fell: [wearers that died in it] }
  const movedOn = (u) => !!fight?.worn.has(u) && (wearerOf(u)?.id || "") !== fight.worn.get(u); // its wearer fell in this fight
  function wearerFalls(lead) {
    const unit = takeOff(lead);
    if (fight) fight.fell.push(unit);
    log(`${unit.name} falls wearing ${called(lead)}.`);
    const next = nearestTo(unit.pos, state.units.filter((u) => u.alive && u !== unit && u.type === "Unit" && u.owner === lead.owner && u.health > 0 && !u.keywords?.Dragon));
    if (next) { wear(lead, next); log(`${called(lead)} passes to ${next.name}.`); }
    else log(`${called(lead)} lies where ${unit.name} fell: nobody is left to carry him.`);
    addLegend(lead, 1, `${unit.name}'s death is worth a verse`);
  }

  const previousDealDamage = dealDamage;
  dealDamage = function (source, target, amount, text) {
    if (fight && /retaliation/.test(String(text || ""))) { // the piece that fought is gone: no blow from it, and none for the next wearer
      for (const [piece, id] of fight.worn) if ((piece === source || piece === target) && (wearerOf(piece)?.id || "") !== id) return false;
    }
    if (!target?.wornV197 || !(amount > 0)) return previousDealDamage.apply(this, arguments);
    reconcile(target);
    const w = target.wornV197, half = shareOf(amount), before = target.health, name = target.name;
    if (!half) { // 1 damage: all of it is the wearer's
      w.hp -= amount;
      log(`${w.unit.name}, wearing ${called(target)}, takes ${amount} ${text} (${Math.max(0, w.hp)}/${w.max}).`);
      return true;
    }
    let result;
    target.name = called(target);
    try { result = previousDealDamage.call(this, source, target, half, `${text} (half of ${amount})`); } finally { target.name = name; }
    const took = before - target.health;
    const all = took <= 0 ? 0 : took === half ? amount : amount + (took - half);
    w.hp -= all;
    w.last = target.health;
    if (all) log(`${w.unit.name}, wearing him, takes ${all} (${Math.max(0, w.hp)}/${w.max}).`);
    return result;
  };
  const previousHealUnit = healUnit;
  healUnit = function (unit, amount) {
    if (!unit?.wornV197) return previousHealUnit.apply(this, arguments);
    reconcile(unit);
    const w = unit.wornV197, before = unit.health, was = w.hp;
    const result = previousHealUnit.apply(this, arguments);
    w.hp = Math.min(w.max, w.hp + Math.max(amount, unit.health - before));
    w.last = unit.health;
    if (w.hp > was) log(`${w.unit.name} heals ${w.hp - was} (${w.hp}/${w.max}).`);
    return result;
  };

  function giveBequest(unit, n) {
    const heirs = state.units.filter((u) => u.alive && u.health > 0 && u.owner === unit.owner && (u.type === "Unit" || u.wornV197));
    const heir = nearestTo(unit.pos, heirs);
    if (!heir) return;
    heir.attack += n;
    heir.maxHealth += n;
    heir.health += n;
    if (heir.wornV197) reconcile(heir);
    window.CornBuffs?.note?.(heir, `${unit.name}'s Bequest`, { attack: n, health: n });
    log(`${unit.name}'s Bequest: ${wearerOf(heir)?.name || heir.name} gains +${n} Attack and +${n} Health.`);
  }
  const previousCleanupDead = cleanupDead;
  cleanupDead = function () {
    if (!live()) return previousCleanupDead.apply(this, arguments);
    for (let i = state.units.length - 1; i >= 0; i--) {
      const u = state.units[i];
      if (!u.alive || !u.wornV197) continue;
      guard("wearer", () => { reconcile(u); if (u.health > 0 && u.wornV197.hp <= 0) wearerFalls(u); });
    }
    const heirs = state.units.filter((u) => u.alive && u.health <= 0 && u.keywords?.Bequest).map((u) => [u, kw(u, "Bequest")]);
    const result = previousCleanupDead.apply(this, arguments);
    guard("bequest", () => { for (const [u, n] of heirs) if (n && !u.alive && !state.winner) giveBequest(u, n); });
    guard("ground", settleGround);
    return result;
  };

  // ---- Double Strike, and what a fight adds to the legend --------------------------------------------------------------------------------
  const previousResolveAttack = resolveAttack;
  resolveAttack = function (attacker, defender, opts) {
    if (!live() || !attacker?.alive || !defender?.alive) return previousResolveAttack.apply(this, arguments);
    const pieces = [attacker, defender].filter(isSkid), twice = !opts?.reactive && kw(attacker, "DoubleStrike") > 0;
    if (!pieces.length && !twice) return previousResolveAttack.apply(this, arguments);
    const outer = fight, self = this, args = arguments;
    fight = { worn: new Map(pieces.map((p) => [p, wearerOf(p)?.id || ""])), fell: [] };
    const here = fight, same = (u) => u.alive && (!here.worn.has(u) || (wearerOf(u)?.id || "") === here.worn.get(u));
    const standing = state.units.filter((u) => u.alive && u.type === "Unit"), heroes = pieces.filter((p) => p.wornV197);
    let result;
    try {
      if (twice) {
        const had = attacker.keywords.FirstStrike, wear = D.tuning.wear;
        attacker.keywords.FirstStrike = Math.max(1, Number(had) || 0);
        D.tuning.wear = 0; // one fight, one loss of Plate
        try { result = previousResolveAttack.apply(self, args); } finally {
          D.tuning.wear = wear;
          if (had) attacker.keywords.FirstStrike = had; else delete attacker.keywords.FirstStrike;
        }
        if (same(attacker) && same(defender) && !state.winner) {
          log(`${attacker.name} strikes twice.`);
          result = previousResolveAttack.apply(self, args);
        } else for (const u of [attacker, defender]) if (same(u) && D.plateOf(u)) D.losePlate(u, wear);
      } else result = previousResolveAttack.apply(self, args);
    } finally { fight = outer; }
    guard("legend", () => {
      for (const p of heroes) {
        const slain = [...standing.filter((u) => !u.alive), ...here.fell.filter((u) => u.owner !== p.owner)].filter((u) => isFoe(u.owner, p.owner));
        if (slain.length) addLegend(p, slain.length, `${plural(slain.length, "enemy").replace("enemys", "enemies")} fell to the wearer`);
      }
      for (const p of pieces) if (p.wornV197) reconcile(p); // a Slayer's growth is the hero's
      for (const u of here.fell) {
        const killer = u.owner === attacker.owner ? defender : attacker;
        if (!isFoe(killer.owner, u.owner)) continue;
        D.remember?.(killer, u);
        if (killer === attacker && attacker.alive) applySlayer(attacker, [u]);
      }
    });
    return result;
  };

  // What the player and the bot are told before they attack.
  if (typeof v065CombatForecast === "function") {
    const previousForecast = v065CombatForecast;
    v065CombatForecast = function (attacker, target) {
      if (!live() || !attacker || !target) return previousForecast.apply(this, arguments);
      const twice = kw(attacker, "DoubleStrike") > 0;
      if (!twice && !attacker.wornV197 && !target.wornV197) return previousForecast.apply(this, arguments);
      const self = this, ask = () => previousForecast.call(self, attacker, target);
      const a = attacker.health, t = target.health;
      // A worn Leader only takes half, so he stands more than his Health says; the wearer may not.
      const tough = (u) => (u.wornV197 ? Math.max(1, u.health * 2) : u.health);
      const backOf = (x) => shareOf(x.retaliation || 0) + shareOf(x.thorns || 0) + shareOf(x.lastWishToAttacker || 0);
      let share = null, backShare = null; // each hit is halved by itself
      let f;
      try {
        attacker.health = tough(attacker);
        target.health = tough(target);
        if (twice) {
          const had = attacker.keywords.FirstStrike;
          attacker.keywords.FirstStrike = Math.max(1, Number(had) || 0);
          let first;
          try { first = ask(); } finally { if (had) attacker.keywords.FirstStrike = had; else delete attacker.keywords.FirstStrike; }
          const down = first.targetDies || (target.wornV197 && target.wornV197.hp <= first.damage);
          if (down || first.attackerDies) f = first;
          else {
            const stood = attacker.health;
            target.health -= target.wornV197 ? shareOf(first.damage) * 2 : first.damage;
            attacker.health = Math.max(1, attacker.health - (attacker.wornV197 ? backOf(first) * 2 : first.attackerDamageTaken));
            const second = ask();
            f = { ...second, damage: first.damage + second.damage, thorns: first.thorns + second.thorns, attackerDamageTaken: first.attackerDamageTaken + second.attackerDamageTaken };
            share = shareOf(first.damage) + shareOf(second.damage);
            backShare = backOf(first) + backOf(second);
            f.attackerDies = f.attackerDamageTaken >= stood;
          }
          f = { ...f, strikes: down ? 1 : 2 };
        } else f = { ...ask() };
      } finally { attacker.health = a; target.health = t; }
      if (target.wornV197) {
        const w = target.wornV197;
        f.worn = { name: w.unit.name, lead: called(target), share: share ?? shareOf(f.damage), dies: w.hp <= f.damage };
        if (f.worn.dies && f.retaliation) { f.attackerDamageTaken -= f.retaliation; if (backShare) backShare -= shareOf(f.retaliation); f.retaliation = 0; f.attackerDies = f.attackerDamageTaken >= a; }
      }
      if (attacker.wornV197 && f.attackerDamageTaken > 0) f.wornBack = { name: attacker.wornV197.unit.name, share: backShare ?? backOf(f), dies: attacker.wornV197.hp <= f.attackerDamageTaken };
      if (attacker.wornV197) f.attackerDies = (backShare ?? backOf(f)) >= a;
      return f;
    };
    for (const k of Object.keys(previousForecast)) v065CombatForecast[k] = previousForecast[k];
  }

  // While he is worn, the board shows the hero (with a Leader's crown and halo).
  if (typeof v067ArtPathForUnit === "function") {
    const previousArtPath = v067ArtPathForUnit;
    v067ArtPathForUnit = function (unit) { return previousArtPath.call(this, unit?.wornV197 ? unit.wornV197.unit : unit); };
  }

  // ---- moves, plays and turns ----------------------------------------------------------------------------------------------------------------
  const after = (result) => { guard("ground", settleGround); return result; };
  const previousMoveUnit = moveUnit;
  moveUnit = function () { return after(previousMoveUnit.apply(this, arguments)); };
  const previousPlayUnit = playUnitCardAt;
  playUnitCardAt = function () { return after(previousPlayUnit.apply(this, arguments)); };
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    guard("start of turn", () => {
      if (!live() || state.winner) return;
      for (const u of state.units) if (u.alive && u.owner === playerId && isSkid(u)) {
        reconcile(u);
        if (!isSilenced(u) && D.plateOf(u) < tuning.plate) D.setPlate(u, tuning.plate); // his own Plate is renewed
      }
      settleGround();
    });
    return result;
  };

  // ---- the two buttons -----------------------------------------------------------------------------------------------------------------------------
  const WEAR_MODE = "hero_blessing_v197";
  const wearers = (owner) => state.units.filter((u) => u.alive && u.owner === owner && u.type === "Unit" && u.health > 0 && !u.keywords?.Dragon); // v0.198: no Dragon wears him
  function wearBlocker(unit) {
    if (!unit?.alive || unit.owner !== state.activePlayer || !unit.keywords?.HeroBlessing) return "no";
    if (isSilenced(unit)) return `${unit.name} is Silenced.`;
    if (unit.statuses?.Stun) return `${unit.name} is Stunned.`;
    if (unit.wornV197 && unit.blessedV197 === turnNow()) return "He has already chosen a hero this turn.";
    if (!wearers(unit.owner).length) return wearerOf(unit) ? "You have no other Unit to wear him." : "You have no Unit to wear him. Play one first.";
    return "";
  }
  function bless(lead, unit) {
    const old = lead.wornV197 ? takeOff(lead) : null;
    lead.blessedV197 = turnNow();
    wear(lead, unit);
    log(`Hero's Blessing: ${unit.name} wears ${called(lead)}${old ? `; ${old.name} steps back` : ""}.`);
  }
  function beginBless(unit) {
    const blocker = wearBlocker(unit);
    if (blocker) { setMessage(blocker); return render(); }
    const list = wearers(unit.owner);
    mode = WEAR_MODE;
    aimCache = { ...emptyLegalCache(), spellRange: list.map((u) => ({ ...u.pos })), spellTileTargets: list.map((u) => ({ ...u.pos })), cardTargets: list };
    legalCache = aimCache;
    setMessage(`${called(unit)}: choose the Unit that will wear him (free).`);
    render();
  }
  const AIMING = new Set([BUILD_MODE, CHOOSE_MODE, SHIFT_MODE, WEAR_MODE]);
  const previousOnHexClick = onHexClick;
  onHexClick = function (h) {
    if (!AIMING.has(mode)) return previousOnHexClick.apply(this, arguments);
    const unit = selectedUnit(), was = mode, spots = aimCache?.spellTileTargets || [];
    mode = "unit";
    aimCache = null;
    if (was === WEAR_MODE) {
      const target = unit && !wearBlocker(unit) && wearers(unit.owner).find((u) => sameHex(u.pos, h));
      if (target) { bless(unit, target); selectUnit(unit.id); } else setMessage("Choose one of your own Units to wear him.");
    } else if (was === BUILD_MODE) {
      if (unit && !buildBlocker(unit) && spots.some((s) => sameHex(s, h))) return beginChoice(unit, h);
      setMessage("Choose a tile within 3 of her, or of a Stone Spire you hold.");
    } else {
      const tile = chosen, slide = was === SHIFT_MODE || (tile && !sameHex(h, tile) && !sameHex(h, unit?.pos || h));
      chosen = null;
      if (unit && tile && slide && !buildBlocker(unit) && spots.some((s) => sameHex(s, h))) build(unit, tile, { shift: { ...h } });
      else if (unit && tile && !buildBlocker(unit) && spots.some((s) => sameHex(s, h))) build(unit, tile, sameHex(h, unit.pos) && !sameHex(tile, unit.pos) ? "level" : "tower");
      else setMessage("The stone stays still.");
    }
    render();
  };
  const previousRenderBoard = renderBoard;
  renderBoard = function () {
    if (AIMING.has(mode) && aimCache) legalCache = aimCache;
    const result = previousRenderBoard.apply(this, arguments);
    guard("choice", drawChoice);
    guard("slide", drawSlide);
    return result;
  };
  // ---- Shift on the flat board: the rock grinds across from its old tile, throwing dust. The piece on it is moved by sound-motion.js in
  // the same time (slideMs). The board is drawn anew at any moment, so the slide is put back where it was in its run.
  const SLIDE = 900;
  let slideSeen = null, sliding = null;
  const pace = () => SLIDE * (Number(window.CornSoundMotion?.settings?.speed) || 1);
  function slideMs(from, to) { const s = state?.shiftV217; return s && sameHex(s.from, from) && sameHex(s.to, to) ? pace() : 0; }
  function drawSlide() {
    if (window.CORN_TRIAL_RUN) return;
    const now = performance.now(), s = state?.shiftV217, n = s?.n || 0;
    if (slideSeen !== null && n === slideSeen + 1) sliding = { start: now, ms: pace(), from: s.from, to: s.to }; // a match picked up half-way doesn't replay it
    slideSeen = n;
    document.getElementById("shiftDustV217")?.remove();
    if (!sliding || now - sliding.start >= sliding.ms * 1.65 || window.CornSoundMotion?.settings?.motion === false) { sliding = null; return; }
    const a = axialToPixel(sliding.from), b = axialToPixel(sliding.to), done = now - sliding.start, dx = a.x - b.x, dy = a.y - b.y;
    const board = document.getElementById("boardSvg"), spot = `${Math.round(b.x)},${Math.round(b.y)}`;
    board?.querySelectorAll(`.tl-mountain[data-at="${spot}"], .watchtower[data-at="${spot}"]`).forEach((rock) => {
      if (!rock.animate) return;
      rock.getAnimations().forEach((x) => x.cancel());
      const shake = (k) => ({ transform: `translate(${(dx * (1 - k) + (k && k < 1 ? (Math.round(k * 12) % 2 ? 1.2 : -1.2) : 0)).toFixed(1)}px, ${(dy * (1 - k)).toFixed(1)}px)`, offset: k });
      const run = rock.animate(Array.from({ length: 13 }, (_, i) => shake(i / 12)), { duration: sliding.ms, easing: "linear" });
      run.currentTime = done;
    });
    const host = board?.querySelector("#boardOrientationGroupV053, .orientation-group-v053");
    if (!host) return;
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.id = "shiftDustV217"; g.setAttribute("pointer-events", "none");
    for (let i = 0; i < 22; i++) {
      const k = i / 21, side = i % 2 ? 1 : -1, len = Math.hypot(dx, dy) || 1, off = side * HEX_SIZE * (0.82 + 0.3 * ((i * 7) % 5) / 5), c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      c.setAttribute("cx", (a.x - dx * k + (-dy / len) * off).toFixed(1)); c.setAttribute("cy", (a.y - dy * k + (dx / len) * off).toFixed(1)); c.setAttribute("r", (HEX_SIZE * (0.07 + 0.03 * (i % 4))).toFixed(1));
      c.setAttribute("fill", i % 5 === 0 ? "#e8a04a" : i % 3 ? "#b8aa94" : "#8d8170");
      c.style.cssText = "opacity: 0; transform-box: fill-box; transform-origin: center;";
      g.appendChild(c);
      const puff = c.animate([{ opacity: 0, transform: "scale(.4)" }, { opacity: 0.75, transform: "scale(1)", offset: 0.25 }, { opacity: 0, transform: "scale(2.1)" }], { duration: sliding.ms * 0.65, delay: sliding.ms * k, easing: "ease-out" });
      puff.currentTime = done;
    }
    host.appendChild(g);
    queueMicrotask(() => { if (g.isConnected && host.lastChild !== g) { const at = done; host.appendChild(g); g.querySelectorAll("circle").forEach((c) => c.getAnimations().forEach((x) => { x.currentTime = at; })); } }); // above the ground, which is drawn after this
  }

  const previousExpendSelected = expendSelected;
  expendSelected = function () {
    const unit = selectedUnit();
    if (unit?.keywords?.Terraform) return beginBuild(unit);
    if (unit?.keywords?.HeroBlessing) return beginBless(unit);
    return previousExpendSelected.apply(this, arguments);
  };
  if (typeof v084AbilityInfo === "function") {
    const previousAbilityInfo = v084AbilityInfo;
    v084AbilityInfo = function () {
      const unit = typeof v084SelectedFriendlyUnit === "function" ? v084SelectedFriendlyUnit() : null;
      if (unit?.keywords?.Terraform) {
        const blocker = buildBlocker(unit);
        return { label: "Raise / Sunder / Shift", enabled: !blocker, hint: blocker || `${unit.name}: raise a Stone Spire, break a tile flat, or slide a Mountain, within 3 of her or of a Stone Spire you hold (1 AP).`, kind: "expend" };
      }
      if (unit?.keywords?.HeroBlessing) {
        const blocker = wearBlocker(unit), wearing = wearerOf(unit);
        return { label: "Hero's Blessing", enabled: !blocker, hint: blocker || `${called(unit)}: choose ${wearing ? `another Unit to wear him (now ${wearing.name})` : "a Unit to wear him"}. Free, once a turn.`, kind: "expend" };
      }
      return previousAbilityInfo.apply(this, arguments);
    };
  }

  // Stone Spires on the flat board: a ring of broken rock with ore in the cracks, so a token can stand inside it, and a line in the tile panel.
  const TOWER_TEXT = `Stone Spire: any piece can climb it for 1 AP, and whoever stands on it has +${tuning.towerRange} Range. It counts as a Mountain. Magda's Sunder brings it down.`;
  function registerTowers() {
    const tl = window.CornTileLanguage;
    if (!tl?.defineEffect) return false;
    const NS = "http://www.w3.org/2000/svg";
    const make = (tag, attrs, parent) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent.appendChild(n); return n; };
    tl.defineEffect({
      id: "watchtower",
      at: (h) => (live() && isTower(h) ? { tower: true } : null),
      draw(layer, h) {
        const c = axialToPixel(h), R = HEX_SIZE * 0.82, g = make("g", { class: "watchtower", "data-at": `${Math.round(c.x)},${Math.round(c.y)}`, "pointer-events": "none" }, layer);
        make("title", {}, g).textContent = TOWER_TEXT;
        // Broken rock all round, open in the middle for the piece that stands on it; the same tile always breaks the same way.
        const chance = (n) => { const v = Math.sin((h.q * 37 + h.r * 71 + n * 13.7) * 12.9898) * 43758.5453; return v - Math.floor(v); };
        const pt = (a, r) => `${(c.x + Math.cos(a) * r).toFixed(1)},${(c.y + Math.sin(a) * r).toFixed(1)}`, n = 9, turn = chance(1) * 6.283;
        make("polygon", { points: Array.from({ length: 14 }, (_, i) => pt(turn + i * 0.4488, R * (0.86 + 0.16 * chance(i + 2)))).join(" "), class: "wt-wall" }, g);
        for (let i = 0; i < n; i++) { // each shard: a lit face and a shaded one, leaning outwards
          const a = turn + (i + 0.25 * chance(i + 20)) * 6.283 / n, half = 0.27 + 0.12 * chance(i + 30), up = -Math.sin(a) * 0.1, tip = pt(a + 0.2 * (chance(i + 40) - 0.5), R * (1.08 + up + 0.2 * chance(i + 50))), foot = R * 0.7;
          make("polygon", { points: `${pt(a - half, foot)} ${tip} ${pt(a, foot * 0.96)}`, class: "wt-lit" }, g);
          make("polygon", { points: `${pt(a, foot * 0.96)} ${tip} ${pt(a + half, foot)}`, class: "wt-shade" }, g);
        }
        make("polygon", { points: Array.from({ length: 11 }, (_, i) => pt(turn + i * 0.5712, R * (0.68 + 0.08 * chance(i + 60)))).join(" "), class: "wt-floor" }, g);
        for (let i = 0; i < 5; i++) { const a = turn + i * 1.2566 + 0.6 * chance(i + 70); make("polyline", { points: `${pt(a, R * 0.92)} ${pt(a + 0.07, R * 0.8)} ${pt(a - 0.02, R * 0.7)}`, class: "wt-ore" }, g); }
      },
      badge: () => ({ cls: "tower", label: `+${tuning.towerRange} Range`, title: TOWER_TEXT }),
      tile: () => ({ name: "Stone Spire", icon: "▲", swatch: "#77695a", block: false, cost: "1 AP, for any piece", rule: `Whoever stands here has +${tuning.towerRange} Range, friend or enemy. It counts as a Mountain. Magda's Sunder brings it down.` })
    });
    // Where Magda is in play, a Mountain says what it does for her side.
    tl.defineEffect({
      id: "mountainHold",
      at: (h) => {
        if (!live() || terrainAt(h) !== Terrain.MOUNTAIN) return null;
        const by = state.units.filter((u) => u.alive && u.type === "Leader" && kw(u, "Mountainhold")).map((u) => u.owner);
        return by.length ? { by } : null;
      },
      draw() {},
      row: (h, { by }) => `<div class="tl-row tower">▲ <b>Mountain Hold</b> (${by.join(", ")}). ${by.join(" and ")}'s Units can climb this for <b>1 AP</b> and have <b>+${tuning.peak}/+${tuning.peak}</b> while they stand on it.</div>`
    });
    return true;
  }
  if (!registerTowers()) window.addEventListener("load", registerTowers, { once: true });

  // The two choices for a tile, with what each would do, before anything happens.
  function drawChoice() {
    if (window.CORN_TRIAL_RUN) return;
    let box = document.getElementById("castellanChoiceV197");
    const unit = mode === CHOOSE_MODE && chosen ? selectedUnit() : null;
    if (!unit || (typeof v058IsBotTurn === "function" && v058IsBotTurn())) { box?.remove(); return; }
    if (!box) {
      box = document.createElement("div");
      box.id = "castellanChoiceV197";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-label", "Raise, Sunder or Shift");
      document.body.appendChild(box);
    }
    const tile = chosen, canTower = towerSpots(unit).some((t) => sameHex(t, tile)), canLevel = !sameHex(tile, unit.pos), hits = levelHits(tile, unit.owner);
    const slides = shiftTo(unit, tile), rider = pieceOn(tile), rock = terrainAt(tile) === Terrain.MOUNTAIN;
    const button = (cls, title, text, off, act) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.disabled = off;
      const head = document.createElement("strong"), line = document.createElement("span");
      head.textContent = title;
      line.textContent = text;
      b.append(head, line);
      b.addEventListener("click", act);
      return b;
    };
    box.replaceChildren(
      button("cc-tower", "Raise", canTower ? `A Stone Spire: +${tuning.towerRange} Range for whoever stands on it, friend or enemy.` : isTower(tile) ? "A Stone Spire already stands here." : "No Stone Spire can rise here.", !canTower, () => onHexClick(tile)),
      button("cc-level", "Sunder", !canLevel ? "Not under her own feet." : hits.length ? `${tuning.level} damage to ${hits.map((u) => u.name.split(",")[0]).join(", ")}.` : "Breaks the tile flat. No enemy is close enough to be hurt.", !canLevel, () => onHexClick(unit.pos)),
      button("cc-shift", "Shift", !rock ? "Only a Mountain or a Stone Spire can slide." : rider && rider.owner !== unit.owner ? "Not with an enemy standing on it." : !slides.length ? "No open ground beside it." : `Slides it one tile${rider ? `, with ${rider === unit ? "her" : rider.name.split(",")[0]} on it` : ""}. You choose where next.`, !slides.length, () => beginShift(unit, tile)),
      button("cc-back", "Another tile", "", false, () => { mode = "unit"; chosen = null; beginBuild(unit); })
    );
    // Beside the tile it is about: under it, or over it when there is no room.
    const hex = document.querySelector(`#boardSvg polygon.hex[data-q="${tile.q}"][data-r="${tile.r}"]`)?.getBoundingClientRect();
    if (!hex) return;
    const w = box.offsetWidth, tall = box.offsetHeight, x = hex.x + hex.width / 2;
    const y = hex.bottom + 10 + tall < window.innerHeight ? hex.bottom + 10 : Math.max(8, hex.top - tall - 10);
    box.style.left = `${Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2)))}px`;
    box.style.top = `${Math.round(y)}px`;
  }

  // ---- Spells --------------------------------------------------------------------------------------------------------------------------------------------
  const previousSpellTargets = legalSpellTargets;
  legalSpellTargets = function (cardId) {
    const out = previousSpellTargets.apply(this, arguments);
    return db[cardId]?.orWearerV197 && Array.isArray(out) ? out.filter((u) => u.type === "Unit" || u.wornV197) : out;
  };
  const MINE = new Set(["dwarf_foothills", "dwarf_highground", "dwarf_collapse", "dwarf_gooddeath", "dwarf_song", "dwarf_verse"]);
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target) {
    const kind = effect?.kind || "";
    if (!MINE.has(kind)) return previousResolve.apply(this, arguments);
    if (!target) return undefined;
    const owner = state.activePlayer, amount = Number(effect.amount || 0), draw = () => { for (let i = 0; i < (effect.draw || 0); i++) drawCard(owner); };
    if (kind === "dwarf_foothills") {
      const foes = foesOf(owner), near = (h) => Math.min(99, ...foes.map((f) => distance(h, f.pos)));
      const spots = neighbors(target.pos).filter((h) => window.CornExpansionRules.canReshape(h) && !inZone(h) && !unitAt(h)).sort((a, b) => near(a) - near(b) || a.q - b.q || a.r - b.r);
      for (const h of spots.slice(0, amount)) window.CornExpansionRules.raiseCrag(h, card.name);
      if (!spots.length) log(`${card.name}: no tile next to ${target.name} can become a Mountain.`);
      draw();
    } else if (kind === "dwarf_highground") {
      const mine = mineOf(owner).filter((u) => u.type === "Unit" || u.wornV197);
      for (const u of mine) D.setPlate(u, D.plateOf(u) + (terrainAt(u.pos) === Terrain.MOUNTAIN ? effect.bonus : amount));
      log(`${card.name}: ${plural(mine.length, "Unit")} gain${mine.length === 1 ? "s" : ""} Plate.`);
      window.CornDwarfDragons?.plated(mine);
    } else if (kind === "dwarf_collapse") {
      const foes = foesOf(owner), falls = allCells().filter((h) => terrainAt(h) === Terrain.MOUNTAIN && foes.some((f) => distance(f.pos, h) <= 1));
      const count = new Map(foes.map((f) => [f, falls.filter((h) => distance(f.pos, h) <= 1).length]));
      for (const h of falls) flatten(h);
      log(`${card.name}: ${plural(falls.length, "Mountain")} fall${falls.length === 1 ? "s" : ""}.`);
      settleGround();
      for (const f of foes) dealDamage(null, f, Math.min(effect.most, amount + effect.bonus * count.get(f)), `${card.name} damage`);
    } else if (kind === "dwarf_gooddeath") {
      const by = foesOf(owner).filter((f) => distance(f.pos, target.pos) === 1);
      if (target.wornV197) { reconcile(target); target.wornV197.hp = 0; } else target.health = 0;
      log(`${card.name}: ${(wearerOf(target) || target).name} goes out singing.`);
      cleanupDead();
      for (const f of by) if (f.alive) dealDamage(null, f, amount, `${card.name} damage`);
      draw();
    } else if (kind === "dwarf_song") {
      target.attack += amount;
      target.remainingAP += 1;
      window.CornBuffs?.note?.(target, card.name, { attack: amount });
      log(`${card.name}: ${(wearerOf(target) || target).name} gains +${amount} Attack and 1 AP.`);
    } else if (kind === "dwarf_verse") {
      const p = state.players[owner];
      let i = (p.graveyard || []).length - 1;
      while (i >= 0 && !(db[p.graveyard[i]]?.type === "Unit" && !db[p.graveyard[i]].token)) i -= 1;
      if (i >= 0) { const [id] = p.graveyard.splice(i, 1); p.hand.push(id); log(`${card.name}: ${db[id].name} returns to ${owner}'s hand.`); } else draw();
    }
    cleanupDead();
    return undefined;
  };

  const style = document.createElement("style");
  style.textContent = `
    #boardSvg .wt-wall { fill: #57504a; stroke: #1f1b17; stroke-width: 1.4; stroke-linejoin: round; }
    #boardSvg .wt-floor { fill: #453e38; stroke: #1f1b17; stroke-width: 1; stroke-linejoin: round; }
    #boardSvg .wt-lit { fill: #a89e90; stroke: #1f1b17; stroke-width: .8; stroke-linejoin: round; }
    #boardSvg .wt-shade { fill: #6a6159; stroke: #1f1b17; stroke-width: .8; stroke-linejoin: round; }
    #boardSvg .wt-ore { fill: none; stroke: #ffab4a; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    #tlLayer .tl-badge.tower rect { fill: rgba(58, 36, 24, .92); stroke: #d8925c; stroke-width: 1.3; }
    #tlLayer .tl-badge.tower text { fill: #ffe6d2; }
    #tlPanel .tl-row.tower { background: rgba(216, 146, 92, .14); border: 1px solid rgba(216, 146, 92, .5); }
    #boardSvg .bp-worn rect { fill: #6a4327; stroke: #ffbf8c; stroke-width: 1.2; }
    #boardSvg .bp-worn text { fill: #fff3e6 !important; font: 700 9.5px system-ui, sans-serif; text-anchor: middle; dominant-baseline: middle; }
    #boardSvg .bp-legend circle { fill: #f2c94c; stroke: #4a3206; stroke-width: 1.4; }
    #boardSvg .bp-legend text { fill: #2d1f04 !important; font: 800 10px system-ui, sans-serif; text-anchor: middle; dominant-baseline: middle; }
    #castellanChoiceV197 { position: fixed; left: 8px; top: 8px; z-index: 9000; display: flex; gap: 8px; padding: 10px; max-width: min(94vw, 780px);
      background: rgba(24, 18, 14, .96); border: 1px solid #d8925c; border-radius: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, .5); }
    #castellanChoiceV197 button { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; justify-content: center; text-align: left; flex: 1 1 0; min-width: 0; min-height: 44px; padding: 8px 12px;
      background: #3a2a20; color: #f6e9d8; border: 1px solid #7d5a40; border-radius: 8px; cursor: pointer; font: inherit; }
    #castellanChoiceV197 button strong { font-size: 15px; }
    #castellanChoiceV197 button span { font-size: 12.5px; line-height: 1.35; opacity: .92; }
    #castellanChoiceV197 button:hover:not(:disabled), #castellanChoiceV197 button:focus-visible { background: #53392a; border-color: #ffbf8c; }
    #castellanChoiceV197 button:disabled { opacity: .5; cursor: default; }
    #castellanChoiceV197 .cc-back { flex: 0 0 auto; }
    @media (max-width: 640px) { #castellanChoiceV197 { flex-direction: column; width: 88vw; } }`;
  document.head.appendChild(style);

  window.CornDwarfLeaders = {
    version: "0.217.0", ids: CARDS.map((c) => c.id), leaders: [MAGDA.id, SKID.id], tuning, keywords: Object.keys(KEYWORDS),
    isTower, climbs, onPeak, settleGround, towerSpots, levelSpots, levelHits, raiseTower, level, shift, shiftTo, slideMs, beginBuild, buildBlocker, build,
    wear, takeOff, bless, wearBlocker, movedOn, wearerOf, reconcile, legendOf, addLegend
  };
})();
