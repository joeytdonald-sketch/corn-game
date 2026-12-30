// v0.148 Finishers: one alternative win card per faction (designer request:
// "I want each deck to have an alternative win condition card").
//
// Each is a slow, telegraphed finisher built from the faction's identity. The
// opponent can see it coming and fight the setup.
//   Daemons   The Burning Pact: needs 2+ of your Elder Demons on the board (your
//             Leader counts as one). Every tile on the line or inside the shape
//             they mark out, and every tile next to it, is set aflame.
//             Six new Elder Demons (5 to 7 Mana) come with it.
//   Nereids   Call of the Old God: needs a third of the board under Water or Flood.
//             Summons the Old God (20/20), who can strike anything on water.
//   Elphin    The World Tree Awakens: needs a quarter of the board to be Forest.
//             Summons the World Tree, which spreads Forest and Poisons enemies
//             outside it every turn.
//   Humanum   Legion's March: needs 4+ Shield, Taunt or Armour Units in one connected
//             line. The whole line marches 3 hexes forward together, then each
//             Unit attacks.
//   Sylphs    Heaven's Wrath: needs 8+ Spells in your graveyard. Lightning for
//             that much damage, halving as it Chains from enemy to enemy.
// New keywords: Slumber (can't act until it wakes), Titanic (can't be Stunned
// or Rooted), Elder, Abyssal Reach, Rootspread, Tideflow.
// v0.148.1: three Nereid tide cards (Rising Tide, The Sea Remembers, Deluge
// Priestess) so the sea can reach the Old God's 50% without lowering it.
(function () {
  "use strict";

  const VERSION = "0.148.1";
  const db = window.CARD_DB;
  const helpers = window.CornNewCards;
  if (!db || !window.DECK_DB || !window.LEADER_DB) return;

  // Tuning knobs (also on window.CornFinishers.tuning for the simulator).
  // v0.212.0 (approved 30 Dec after 642 test games): the Pact with two Elders (three before), the Old God at a third of the board (half before),
  // the World Tree at a quarter (30% before; 20% was too easy: Oakheart won 88% of the games she cast it in).
  const tuning = { elderMin: 2, pactRounds: 3, waterShare: 1 / 3, forestShare: 0.25, legionMin: 4, marchSteps: 3, spellsNeeded: 8, wrathReach: 2 };

  const elder = (id, name, cost, attack, health, keywords, text, flavour, extra = {}) => ({
    id, name, faction: "Daemons", type: "Unit", cost, attack, health, move: 2, range: 1, archetype: "core",
    keywords: { Elder: 1, ...keywords }, text: `Elder Demon. ${text}`, flavour, ...extra
  });

  const CARDS = [
    // ---- Daemons: six Elder Demons, strong for their cost, high Attack, no healing.
    // v0.149.0: each has its own trick (Kindle, Inferno, speed, Sacrifice, Hellgate, Soulfeed).
    elder("daemon_elder_of_cinders", "Elder of Cinders", 5, 5, 6, { Kindle: 1, Flameborn: 1 }, "Kindle: sets its tile aflame when played. Flameborn: heals in Flame.",
      "Older than the pit, and still hungry."),
    elder("daemon_elder_of_ash", "Elder of Ash", 5, 4, 7, { Flameborn: 1, LastWishInferno: 1 }, "Flameborn. Last Wish: set its tile and every tile next to it aflame.",
      "Where it falls, nothing grows for an age."),
    elder("daemon_elder_of_embers", "Elder of Embers", 5, 4, 6, { Ignite: 1 }, "Ignite. Move 3.",
      "The first spark of every fire was its idea.", { move: 3 }),
    elder("daemon_elder_of_the_pyre", "Elder of the Pyre", 8, 8, 8, { Sacrifice: 1 }, "Sacrifice: destroy one of your Units as you play this; it costs that Unit's Mana cost less and enters on its tile.",
      "It keeps the bones of every war it lit."),
    elder("daemon_elder_of_brimstone", "Elder of Brimstone", 6, 5, 7, { Hellgate: 1, Flameborn: 1 }, "Hellgate: may be played on any empty tile ringed by Flame. Flameborn.",
      "Sulphur on its breath, and a crown of smoke."),
    elder("daemon_elder_of_the_abyss", "Elder of the Abyss", 7, 7, 8, { Soulfeed: 1, Ignite: 1 }, "Soulfeed: +1 Attack and +1 Health whenever another of your Units dies. Ignite.",
      "The pit has a bottom. This is what lives there."),

    // ---- the five finishers
    {
      id: "daemon_the_burning_pact", name: "The Burning Pact", faction: "Daemons", type: "Spell", cost: 6, archetype: "core", finisher: "pact",
      target: "ally", effects: [{ kind: "burning_pact" }],
      text: "Finisher. Needs 2 or more of your Elder Demons on the board (your Leader counts as one); target one. Two mark out a line, three or more a shape: every tile in it, and every tile next to it, is set aflame for 3 rounds.",
      flavour: "Six thrones, one fire, and nowhere left to stand."
    },
    {
      id: "nereid_call_of_the_old_god", name: "Call of the Old God", faction: "Nereids", type: "Spell", cost: 8, archetype: "core", finisher: "oldgod",
      target: "ally", effects: [{ kind: "summon_titan", card: "nereid_the_old_god", prefer: "water" }],
      text: "Finisher. Needs a third of the board to be Water or Flood. Summon the Old God on an empty tile within 2 of target ally, on water if possible.",
      flavour: "The sea was only ever its bed."
    },
    {
      id: "elphin_the_world_tree_awakens", name: "The World Tree Awakens", faction: "Elphin", type: "Spell", cost: 8, archetype: "core", finisher: "worldtree",
      target: "ally", effects: [{ kind: "summon_titan", card: "elphin_the_world_tree", prefer: "forest" }],
      text: "Finisher. Needs a quarter of the board to be Forest. Summon the World Tree on an empty tile within 2 of target ally, in Forest if possible.",
      flavour: "Every root in the wood was always one tree."
    },
    {
      id: "humanum_legions_march", name: "Legion's March", faction: "Humanum", type: "Spell", cost: 6, archetype: "core", finisher: "legion",
      target: "ally", effects: [{ kind: "legion_march" }],
      text: "Finisher. Target an allied Unit in a group of 4 or more of your Units standing together, and choose a direction. The group forms a line through it and marches up to 3 hexes that way as one, ignoring terrain. Enemy Units in its path are pushed back ahead of it, 1 hex per step, and dealt 1 damage (once each). The line stops at an enemy that can't be pushed. The line gains Armour (1) until your next turn; its Units keep their AP and attacks.",
      flavour: "Not one step back. Three forward."
    },
    {
      id: "sylph_heavens_wrath", name: "Heaven's Wrath", faction: "Sylphs", type: "Spell", cost: 8, archetype: "core", finisher: "wrath",
      target: "enemy", effects: [{ kind: "heavens_wrath" }],
      text: "Finisher. Needs 8 or more Spells in your graveyard. Deal damage to target enemy equal to the Spells in your graveyard, then Chain: the bolt jumps to the nearest other enemy within 2, dealing half as much each jump.",
      flavour: "Every storm you ever called, all at once."
    },

    // ---- Nereid tide package: raise the sea toward the Old God's 50%
    {
      id: "nereid_rising_tide", name: "Rising Tide", faction: "Nereids", type: "Spell", cost: 4, archetype: "core",
      target: "tile", effect: { kind: "flood_tiles", radius: 2 }, targetRange: 3,
      text: "Range 3. Flood target tile and every tile within 2 of it (not Mountains).",
      flavour: "The tide comes in. This time it forgets to leave."
    },
    {
      id: "nereid_the_sea_remembers", name: "The Sea Remembers", faction: "Nereids", type: "Spell", cost: 5, archetype: "core",
      target: "ally", effects: [{ kind: "flood_coast", amount: 8 }],
      text: "Flood the 8 tiles next to Water or Flood that are nearest target ally (not Mountains).",
      flavour: "Every valley was a seabed once. The sea has not forgotten."
    },
    {
      id: "nereid_deluge_priestess", name: "Deluge Priestess", faction: "Nereids", type: "Unit", cost: 3, attack: 1, health: 3, move: 2, range: 1, archetype: "core",
      keywords: { Waterwalk: 1, Wellspring: 1, Tideflow: 1 },
      text: "Waterwalk. Wellspring. Tideflow: at the start of your turn, Flood a tile next to her.",
      flavour: "She does not call the sea. She simply stops holding it back."
    },

    // ---- summoned Titans (not in decks or drafts)
    {
      id: "nereid_the_old_god", name: "The Old God", faction: "Nereids", type: "Unit", cost: 10, attack: 20, health: 20, move: 3, range: 2,
      archetype: "core", draftHidden: true, token: true,
      keywords: { Titanic: 1, Slumber: 1, AbyssalReach: 1 },
      text: "Titanic. Slumber (1). Abyssal Reach: can attack any enemy standing on Water or Flood, at any range.",
      flavour: "It does not rise. The sea falls away from it."
    },
    {
      id: "elphin_the_world_tree", name: "The World Tree", faction: "Elphin", type: "Unit", cost: 10, attack: 0, health: 30, move: 0, range: 1,
      archetype: "core", draftHidden: true, token: true,
      keywords: { Titanic: 1, Taunt: 2, Rootspread: 1 },
      text: "Titanic. Taunt (2). Rootspread: at the start of your turn, Forest spreads 1 hex further from it, and every enemy Unit not in Forest gains Poison (2).",
      flavour: "Its shade is the whole world now."
    }
  ];

  const KEYWORDS = {
    Elder: ["Daemons", "An Elder Demon. The Burning Pact needs 2 or more of them on the board; your Leader counts as one."],
    Slumber: ["Status", "Can't move, attack or use actions until it wakes. Slumber (1): it sleeps through your next turn."],
    Titanic: ["Combat", "A god-sized Unit. Can't be Stunned or Rooted."],
    AbyssalReach: ["Nereids", "Can attack any enemy standing on Water or Flood, at any range."],
    Tideflow: ["Nereids", "At the start of your turn, Flood a tile next to this Unit that is not already Water, Flood or Mountain."],
    Rootspread: ["Elphin", "At the start of your turn, Forest spreads 1 hex further from this Unit, and every enemy Unit not in Forest gains Poison (2)."]
  };
  for (const [name, [group, text]] of Object.entries(KEYWORDS)) {
    if (window.KEYWORD_DB) window.KEYWORD_DB[name] = { group, text };
  }
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Slumber = KEYWORDS.Slumber[1];

  // ---- register the cards -----------------------------------------------------------
  for (const card of CARDS) {
    if (db[card.id]) continue;
    if (helpers?.placeholderArt) {
      const art = helpers.placeholderArt(card);
      const picture = { mode: "linked", src: art, fit: "cover", placeholder: true };
      const vanity = { frame: card.type, texture: card.faction.toLowerCase(), watermark: card.faction };
      helpers.lockPicture(vanity, ["art", "thumbnail", "cardRender"], picture);
      const entry = { ...card, cardId: card.id, artist: "Placeholder", placeholderArt: true };
      helpers.lockPicture(entry, ["artOnlySrc", "thumbnailSrc", "cardRenderSrc", "image"], art);
      helpers.lockPicture(entry, ["vanity"], vanity);
      db[card.id] = entry;
    } else {
      db[card.id] = { ...card, cardId: card.id };
    }
  }

  // ---- board measures ---------------------------------------------------------------
  const isWater = (h) => { const t = terrainAt(h); return t === Terrain.WATER || t === Terrain.FLOOD; };
  const isForest = (h) => terrainAt(h) === Terrain.FOREST;
  function boardShare(test) {
    const cells = typeof mainBoardCells === "function" ? mainBoardCells() : [];
    if (!cells.length) return 0;
    return cells.filter(test).length / cells.length;
  }
  const elders = (owner) => allies(owner).filter((u) => hasKeyword(u, "Elder") || (u.type === "Leader" && state.players?.[owner]?.faction === "Daemons")); // v0.151: a Daemon Leader counts as an Elder
  const graveSpells = (owner) => (state.players[owner]?.graveyard || []).filter((id) => db[id]?.type === "Spell" && !db[id]?.finisher).length;
  const shieldWall = (u) => !!u && u.alive; // v0.151: any of your Units form the Legion
  function legionOf(start) {
    if (!start || !shieldWall(start)) return [];
    const group = [start];
    const pool = allies(start.owner).filter(shieldWall);
    for (let i = 0; i < group.length; i++) {
      for (const u of pool) if (!group.includes(u) && distance(u.pos, group[i].pos) === 1) group.push(u);
    }
    return group;
  }
  const pct = (x) => `${Math.round(x * 100)}%`;

  // Why a finisher can't be cast now (null when it can).
  function blocker(card, owner) {
    switch (card?.finisher) {
      case "pact": { const n = elders(owner).length; return n >= tuning.elderMin ? null : `needs ${tuning.elderMin} Elder Demons on the board (you have ${n})`; }
      case "oldgod": { const s = boardShare(isWater); return s >= tuning.waterShare ? null : `needs ${pct(tuning.waterShare)} of the board under Water or Flood (it is ${pct(s)})`; }
      case "worldtree": { const s = boardShare(isForest); return s >= tuning.forestShare ? null : `needs ${pct(tuning.forestShare)} of the board to be Forest (it is ${pct(s)})`; }
      case "wrath": { const n = graveSpells(owner); return n >= tuning.spellsNeeded ? null : `needs ${tuning.spellsNeeded} Spells in your graveyard (you have ${n})`; }
      case "legion": {
        const biggest = Math.max(0, ...allies(owner).map((u) => legionOf(u).length));
        return biggest >= tuning.legionMin ? null : `needs ${tuning.legionMin} of your Units standing next to each other in one group (your biggest group has ${biggest})`;
      }
      default: return null;
    }
  }

  if (typeof legalSpellTargets === "function") {
    const previousTargets = legalSpellTargets;
    legalSpellTargets = function (cardId, owner, source) {
      const list = previousTargets.apply(this, arguments);
      const card = db[cardId];
      if (!card?.finisher) return list;
      if (blocker(card, owner)) return [];
      if (card.finisher === "pact") return (list || []).filter((u) => elders(owner).includes(u));
      if (card.finisher === "legion") return (list || []).filter((u) => legionOf(u).length >= tuning.legionMin);
      return list;
    };
  }
  if (typeof v028ExplainSpellTargetIssue === "function") {
    const previousExplain = v028ExplainSpellTargetIssue;
    v028ExplainSpellTargetIssue = function (cardId, owner) {
      const card = db[cardId];
      const why = card?.finisher ? blocker(card, owner) : null;
      if (why) return `${card.name} ${why}.`;
      return previousExplain.apply(this, arguments);
    };
  }

  // v0.158.7: a finisher whose condition isn't met shows as unplayable in the hand, with
  // the reason on the card and in the message when it's clicked (playtest: "it wasn't
  // clear why the 7 Mana spell wasn't working").
  if (typeof v027CardCannotPlayReason === "function") {
    const previousCannot = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId) {
      const reason = previousCannot.apply(this, arguments);
      if (reason || !card?.finisher) return reason;
      const why = blocker(card, playerId || state.activePlayer);
      return why ? `Finisher: ${why}.` : reason;
    };
  }

  // ---- geometry for the Burning Pact -------------------------------------------------
  const toXY = (h) => ({ x: h.q + h.r / 2, y: h.r * Math.sqrt(3) / 2 });
  function hull(points) {
    const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lower = [], upper = [];
    for (const pt of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], pt) <= 0) lower.pop(); lower.push(pt); }
    for (const pt of p.slice().reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], pt) <= 0) upper.pop(); upper.push(pt); }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }
  function segDist(pt, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len)) : 0;
    return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
  }
  function insideShape(pt, poly) {
    if (poly.length === 1) return Math.hypot(pt.x - poly[0].x, pt.y - poly[0].y) < 0.01;
    for (let i = 0; i < poly.length; i++) if (segDist(pt, poly[i], poly[(i + 1) % poly.length]) < 0.01) return true;
    if (poly.length < 3) return false;
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const c = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
      if (Math.abs(c) < 1e-9) continue;
      if (!sign) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false;
    }
    return true;
  }

  // v0.212.0: the tiles The Burning Pact sets aflame, for Elders standing on these tiles. inside: the line two of them make, or the shape
  // three or more make. edge: every other tile next to one of those. Also read by its board effect (saga-board.js).
  const cornersOf = (spots) => hull(spots.map(toXY)).map((p) => spots.find((h) => Math.hypot(toXY(h).x - p.x, toXY(h).y - p.y) < 0.01));
  function pactTiles(spots) {
    const shape = hull(spots.map(toXY)), cells = allCells().filter((h) => isPlayableCell(h)), marked = new Set();
    for (const h of allCells()) if (insideShape(toXY(h), shape)) marked.add(key(h.q, h.r));
    // Two Elders who don't stand in a straight row of tiles: walk the line tile by tile, so that it has no gaps.
    if (shape.length === 2) {
      const [a, b] = cornersOf(spots), n = distance(a, b);
      for (let i = 0; i <= n; i++) marked.add(nearestTile(a.q + (b.q - a.q) * i / (n || 1) + 1e-6, a.r + (b.r - a.r) * i / (n || 1) + 2e-6));
    }
    const beside = new Set();
    for (const h of allCells()) if (marked.has(key(h.q, h.r))) for (const n of neighbors(h)) if (!marked.has(key(n.q, n.r))) beside.add(key(n.q, n.r));
    return { inside: cells.filter((h) => marked.has(key(h.q, h.r))), edge: cells.filter((h) => beside.has(key(h.q, h.r))) };
  }
  function nearestTile(q, r) {
    const s = -q - r, dq = Math.abs(Math.round(q) - q), dr = Math.abs(Math.round(r) - r), ds = Math.abs(Math.round(s) - s);
    if (dq > dr && dq > ds) return key(-Math.round(r) - Math.round(s), Math.round(r));
    return dr > ds ? key(Math.round(q), -Math.round(q) - Math.round(s)) : key(Math.round(q), Math.round(r));
  }

  function placeTitan(tokenId, target, prefer, owner) {
    const token = db[tokenId];
    const good = prefer === "water" ? isWater : prefer === "forest" ? isForest : () => false;
    const spots = allCells()
      .filter((h) => isPlayableCell(h) && !unitAt(h) && terrainAt(h) !== Terrain.MOUNTAIN && distance(h, target.pos) <= 2)
      .sort((a, b) => (good(b) - good(a)) || (distance(a, target.pos) - distance(b, target.pos)));
    if (!spots.length) { log(`No room for ${token.name}.`); return null; }
    const unit = makeUnitFromCard(token, owner, spots[0]);
    unit.remainingAP = 0;
    unit.attacksMade = 1;
    if (token.keywords?.Slumber) unit.statuses.Slumber = { name: "Slumber", value: token.keywords.Slumber, duration: null };
    state.units.push(unit);
    log(`${token.name} rises at (${spots[0].q},${spots[0].r}).`);
    return unit;
  }

  function nearestEnemyLeader(owner, from) {
    return enemies(owner).filter((u) => u.type === "Leader").sort((a, b) => distance(a.pos, from) - distance(b.pos, from))[0] || null;
  }

  // ---- effects ------------------------------------------------------------------------
  const previousResolve = resolveSingleSpellEffect;
  resolveSingleSpellEffect = function (card, effect, target, source) {
    const kind = effect?.kind;
    const owner = state.activePlayer;
    try {
      if (kind === "burning_pact") {
        const { inside, edge } = pactTiles(elders(owner).map((u) => u.pos));
        const lit = [];
        for (const h of [...inside, ...edge]) {
          if (window.CornDaemons?.ignite?.(h, null, owner)) {
            state.flames[key(h.q, h.r)].until = state.turnNumber + tuning.pactRounds;
            lit.push(h);
          }
        }
        log(`${card.name}: ${elders(owner).length} Elders set ${lit.length} tiles aflame for ${tuning.pactRounds} rounds.`);
        return;
      }
      if (kind === "flood_coast") {
        const coast = allCells()
          .filter((h) => isPlayableCell(h) && !isWater(h) && terrainAt(h) !== Terrain.MOUNTAIN && neighbors(h).some((n) => isWater(n)))
          .sort((a, b) => distance(a, target.pos) - distance(b, target.pos))
          .slice(0, Number(effect.amount || 8));
        coast.forEach((h) => { floodTile(h); if (state.flames) delete state.flames[key(h.q, h.r)]; });
        log(`${card.name} floods ${coast.length} tile${coast.length === 1 ? "" : "s"}. The sea is ${pct(boardShare(isWater))} of the board.`);
        return;
      }
      if (kind === "summon_titan") { placeTitan(effect.card, target, effect.prefer, owner); return; }
      if (kind === "legion_march") { legionMarch(card, target, owner); return; }
      if (kind === "heavens_wrath") {
        let amount = graveSpells(owner);
        const struck = [];
        let current = target;
        while (current && amount >= 1) {
          dealDamage(null, current, amount, card.name);
          struck.push(current);
          const from = current.pos;
          amount = Math.floor(amount / 2);
          current = enemies(owner)
            .filter((u) => !struck.includes(u) && !hasKeyword(u, "Cloak") && distance(u.pos, from) <= tuning.wrathReach)
            .sort((a, b) => distance(a.pos, from) - distance(b.pos, from))[0];
        }
        log(`${card.name} strikes ${struck.length} enem${struck.length === 1 ? "y" : "ies"}.`);
        return;
      }
    } catch (error) { console.warn("finishers:", kind, error); return; }
    return previousResolve.apply(this, arguments);
  };

  // v0.158.9 (playtest: "weak for a finisher"; "the player should choose the direction, the units
  // line up, then advance and finish in that line"):
  //   1. the player picks the direction (the bot, sims and tests march at the nearest enemy Leader);
  //   2. the group forms a line abreast through the target, facing that way;
  //   3. the line advances up to 3 hexes as one, ignoring terrain. An enemy Unit in its path is
  //      pushed back ahead of it, 1 hex per step, and dealt 1 damage once. Your own Units
  //      outside the line, an enemy that can't be pushed, or the board's edge stop it;
  //   4. (v0.158.18) no free attacks: the Units keep their AP and attack as normal afterwards;
  //   5. the line locks shields: Armour (1) until your next turn.
  function legionDirection(target, owner) {
    const chosen = Number(state.legionDirV01589);
    delete state.legionDirV01589;
    if (Number.isInteger(chosen) && chosen >= 0 && chosen < 6) return chosen;
    const foe = nearestEnemyLeader(owner, target.pos);
    let best = 0;
    if (!foe) return best;
    DIRECTIONS.forEach((d, i) => {
      const n = { q: target.pos.q + d.q, r: target.pos.r + d.r };
      const b = DIRECTIONS[best];
      if (distance(n, foe.pos) < distance({ q: target.pos.q + b.q, r: target.pos.r + b.r }, foe.pos)) best = i;
    });
    return best;
  }
  const addHex = (a, b) => ({ q: a.q + b.q, r: a.r + b.r });
  // Slots of a line abreast through `centre`, facing DIRECTIONS[dir]: a zig-zag rank (a straight
  // perpendicular line skips every other hex), nearest slots first, alternating sides.
  function lineSlots(centre, dir, count) {
    const D = (k) => DIRECTIONS[((dir + k) % 6 + 6) % 6];
    const sides = [[D(2), D(1)], [D(4), D(5)]]; // [half step back, then level again]
    const slots = [centre];
    const tips = [centre, centre];
    for (let k = 0; slots.length < count + 12 && k < 20; k++) {
      for (let s = 0; s < 2; s++) {
        const [back, fwd] = sides[s];
        const step = k % 2 === 0 ? back : fwd;
        tips[s] = addHex(tips[s], step);
        slots.push(tips[s]);
      }
    }
    return slots;
  }
  function formLine(group, target, dir) {
    const slots = lineSlots(target.pos, dir, group.length)
      .filter((h) => isPlayableCell(h) && (!unitAt(h) || group.includes(unitAt(h))));
    const left = group.filter((u) => u !== target);
    const placed = new Map([[target, target.pos]]);
    for (const slot of slots.slice(1)) {
      if (!left.length) break;
      left.sort((a, b) => distance(a.pos, slot) - distance(b.pos, slot));
      placed.set(left.shift(), slot);
    }
    // Any Unit without a slot stays where it is and marches with the line.
    for (const [u, pos] of placed) u.pos = { ...pos };
  }
  function legionMarch(card, target, owner) {
    const group = legionOf(target);
    if (group.length < tuning.legionMin) return;
    const best = legionDirection(target, owner);
    const dir = DIRECTIONS[best];
    formLine(group, target, best);
    // v0.158.18 (playtest: "line up, push 3 hexes, displaced enemies go back 1 take 1 dmg,
    // units do not auto attack as they have their own attacks"): each step, an enemy in the
    // path is pushed back 1 hex ahead of the line; it takes 1 damage the first time only. An
    // enemy that can't be pushed stops the line. No crush damage and no free attacks: the
    // Units keep their AP and can attack afterwards as normal.
    let steps = 0;
    const displaced = new Set();
    for (let s = 0; s < tuning.marchSteps; s++) {
      const dests = group.map((u) => addHex(u.pos, dir));
      // Your own Units outside the line, or the board's edge, halt it before anything is moved.
      const halted = dests.some((n) => {
        const there = unitAt(n);
        return !isPlayableCell(n) || (there && there.owner === owner && !group.includes(there));
      });
      if (halted) break;
      const inPath = [...new Set(dests.map((n) => unitAt(n)).filter((e) => e && e.alive && isFoe(e.owner, owner)))];
      let blocked = false;
      for (const foe of inPath) {
        const back = addHex(foe.pos, dir);
        const free = isPlayableCell(back) && !unitAt(back) && !dests.some((n) => sameHex(n, back));
        if (!free) { blocked = true; log(`${foe.name} can't be pushed back: ${card.name} stops.`); continue; }
        foe.pos = { ...back };
        if (!displaced.has(foe)) { displaced.add(foe); dealDamage(null, foe, 1, `${card.name} (pushed back to (${back.q},${back.r}))`); }
        else log(`${foe.name} is pushed back to (${back.q},${back.r}) by ${card.name}.`);
      }
      if (inPath.length) cleanupDead();
      if (state.winner || blocked) break;
      if (!group.every((u, i) => { const there = unitAt(dests[i]); return !there || group.includes(there); })) break;
      group.forEach((u, i) => { u.pos = dests[i]; });
      steps++;
    }
    for (const u of group) u.facing = best;
    for (const u of group) {
      if (!u.alive) continue;
      u.keywords = u.keywords || {};
      u.keywords.Armour = (Number(u.keywords.Armour) || 0) + 1;
      u.legionArmourV01589 = (Number(u.legionArmourV01589) || 0) + 1;
      window.CornBuffs?.note(u, card.name, { text: "Armour (1) until your next turn" });
    }
    log(`${card.name}: ${group.length} Units form a line and march ${steps} hex${steps === 1 ? "" : "es"}, displacing ${displaced.size} enem${displaced.size === 1 ? "y" : "ies"}. The line locks shields (Armour 1 until your next turn); its Units can still attack this turn.`);
  }
  // The locked shields drop at the start of their owner's next turn.
  if (typeof startTurn === "function") {
    const previousStartTurn = startTurn;
    startTurn = function (playerId) {
      for (const u of (state.units || [])) {
        if (u.owner !== playerId || !u.legionArmourV01589) continue;
        const left = (Number(u.keywords?.Armour) || 0) - u.legionArmourV01589;
        if (left > 0) u.keywords.Armour = left; else if (u.keywords) delete u.keywords.Armour;
        delete u.legionArmourV01589;
        if (Array.isArray(u.buffs)) u.buffs = u.buffs.filter((b) => !(b.from === "Legion's March" && /until your next turn/.test(b.text || "")));
      }
      return previousStartTurn.apply(this, arguments);
    };
  }

  // ---- Slumber, Titanic, Abyssal Reach ---------------------------------------------------
  const previousCanAct = canActWith;
  canActWith = function (unit) {
    const err = previousCanAct.apply(this, arguments);
    if (err) return err;
    if (unit?.statuses?.Slumber) return `${unit.name} is in Slumber.`;
    return null;
  };

  const previousApplyStatus = applyStatus;
  applyStatus = function (unit, name) {
    if (unit && hasKeyword(unit, "Titanic") && (name === "Stun" || name === "Root")) {
      log(`${unit.name} is Titanic: it can't be ${name === "Stun" ? "Stunned" : "Rooted"}.`);
      return;
    }
    return previousApplyStatus.apply(this, arguments);
  };

  const previousLegalAttacks = legalAttacks;
  legalAttacks = function (unit) {
    const list = previousLegalAttacks.apply(this, arguments) || [];
    if (!unit || !hasKeyword(unit, "AbyssalReach")) return list;
    if (canActWith(unit) || unit.remainingAP < 1 || unit.attacksMade >= 1) return list;
    if (typeof tauntPressure === "function" && tauntPressure(unit).length) return list;
    const extra = enemies(unit.owner).filter((e) => isWater(e.pos) && !hasKeyword(e, "Cloak") && !list.some((x) => x.id === e.id));
    return list.concat(extra);
  };
  const previousAttackUnit = attackUnit;
  attackUnit = function (attacker, target) {
    if (attacker && target && hasKeyword(attacker, "AbyssalReach") && isWater(target.pos) && distance(attacker.pos, target.pos) > attacker.range) {
      const range = attacker.range;
      attacker.range = 99;
      try { return previousAttackUnit.apply(this, arguments); } finally { attacker.range = range; }
    }
    return previousAttackUnit.apply(this, arguments);
  };

  // ---- start of turn: Slumber wears off, the World Tree grows -------------------------------
  const previousStartTurn = startTurn;
  startTurn = function (playerId) {
    const result = previousStartTurn.apply(this, arguments);
    try {
      for (const u of allies(playerId)) {
        const sl = u.statuses?.Slumber;
        if (sl) {
          if (sl.value > 0) sl.value -= 1;
          else { delete u.statuses.Slumber; log(`${u.name} wakes from its Slumber.`); }
        }
        if (hasKeyword(u, "Tideflow")) {
          const spot = neighbors(u.pos).find((h) => isPlayableCell(h) && !isWater(h) && terrainAt(h) !== Terrain.MOUNTAIN);
          if (spot) { floodTile(spot); if (state.flames) delete state.flames[key(spot.q, spot.r)]; log(`${u.name}'s Tideflow floods (${spot.q},${spot.r}).`); }
        }
        if (hasKeyword(u, "Rootspread")) {
          u.rootRadius = (u.rootRadius || 0) + 1;
          let grown = 0;
          for (const h of allCells()) {
            if (!isPlayableCell(h) || distance(h, u.pos) > u.rootRadius || terrainAt(h) !== Terrain.PLAINS) continue;
            state.terrain[key(h.q, h.r)] = Terrain.FOREST;
            grown++;
          }
          const poisoned = enemies(playerId).filter((e) => !isForest(e.pos));
          for (const e of poisoned) {
            const cur = e.statuses.Poison;
            e.statuses.Poison = { name: "Poison", value: Math.max(cur?.value || 0, 2), duration: cur?.duration ?? null };
          }
          log(`${u.name}: Forest spreads ${grown} tile${grown === 1 ? "" : "s"}; ${poisoned.length} enem${poisoned.length === 1 ? "y is" : "ies are"} Poisoned (2).`);
        }
      }
    } catch (error) { console.warn("finishers startTurn:", error); }
    return result;
  };

  // ---- put each faction's finisher in its four Leader decks ----------------------------------
  const PACKAGES = {
    Daemons: ["daemon_the_burning_pact", "daemon_elder_of_cinders", "daemon_elder_of_ash", "daemon_elder_of_embers", "daemon_elder_of_the_pyre", "daemon_elder_of_brimstone", "daemon_elder_of_the_abyss"],
    Nereids: ["nereid_call_of_the_old_god", "nereid_rising_tide", "nereid_the_sea_remembers", "nereid_deluge_priestess"],
    Elphin: ["elphin_the_world_tree_awakens"],
    Humanum: ["humanum_legions_march"],
    Sylphs: ["sylph_heavens_wrath"]
  };
  for (const deck of Object.values(window.DECK_DB)) {
    if (!deck?.leaderDeck || !PACKAGES[deck.faction]) continue;
    const add = PACKAGES[deck.faction].filter((id) => db[id] && !deck.cardIds.includes(id));
    if (!add.length) continue;
    const anchor = window.LEADER_DB[deck.leader]?.archetype;
    const count = (id) => deck.cardIds.filter((x) => x === id).length;
    // Cut second copies first, outside the Leader's archetype, most expensive first.
    for (let i = 0; i < add.length; i++) {
      const pick = [...new Set(deck.cardIds)]
        .filter((id) => !PACKAGES[deck.faction].includes(id))
        .sort((a, b) => (count(b) > 1) - (count(a) > 1) || (db[a].archetype === anchor) - (db[b].archetype === anchor) || (db[b].cost || 0) - (db[a].cost || 0))[0];
      deck.cardIds.splice(deck.cardIds.lastIndexOf(pick), 1);
    }
    deck.cardIds.push(...add);
    if (window.CornLeaderDecks?.decks?.[deck.leader]) window.CornLeaderDecks.decks[deck.leader] = deck.cardIds;
  }

  window.CornFinishers = { version: VERSION, tuning, cards: CARDS.map((c) => c.id), blocker, boardShare, legionOf, elders, pactTiles, cornersOf };
})();

// v0.149.7 — Saga Spells: a faction's biggest Spells can only be cast by its
// Leader. A 1-Mana Unit calling down the Old God made no sense.
(function () {
  const SAGA = [
    // The Finishers.
    "daemon_the_burning_pact", "elphin_the_world_tree_awakens", "humanum_legions_march",
    "nereid_call_of_the_old_god", "sylph_heavens_wrath",
    // The 6-Mana area blasts.
    "daemon_conflagration", "elphin_wrath_of_the_wildwood", "humanum_judgement_of_dawn", "sylph_storm_front"
  ];
  const TEXT = "Saga Spell: only your Leader can cast it (it can't be cast from any other Unit).";
  if (window.KEYWORD_DB) window.KEYWORD_DB.Saga = { group: "Spell", text: TEXT };
  if (typeof STATUS_RULES === "object" && STATUS_RULES) STATUS_RULES.Saga = TEXT;
  const cards = window.CARD_DB || {};
  for (const id of SAGA) {
    const card = cards[id];
    if (!card || card.keywords?.Saga) continue;
    card.keywords = { ...(card.keywords || {}), Saga: 1 };
    card.text = `Saga. ${(card.text || "").trim()}`;
  }
  const isSaga = (cardId) => !!(window.CARD_DB || {})[cardId]?.keywords?.Saga;
  if (typeof legalSpellSources === "function" && !legalSpellSources.__saga) {
    const previous = legalSpellSources;
    legalSpellSources = function (cardId) {
      const sources = previous.apply(this, arguments);
      return isSaga(cardId) ? sources.filter((u) => u.type === "Leader") : sources;
    };
    legalSpellSources.__saga = true;
  }
  if (typeof v027CardCannotPlayReason === "function") {
    const previousReason = v027CardCannotPlayReason;
    v027CardCannotPlayReason = function (card, playerId) {
      const reason = previousReason.apply(this, arguments);
      if (reason && card && isSaga(card.id) && /source|cast/i.test(reason)) return "Saga Spell: only your Leader can cast it, and your Leader can't right now (Stunned?).";
      return reason;
    };
  }
  window.CornSaga = { cards: SAGA.slice(), isSaga };
})();
