// v0.122 — Draft mode (local, against the bot or hot-seat).
//
// In the setup screen, choose "Draft a deck" as a seat's deck. When the match
// starts, each drafting seat:
//   1. picks a Leader: 1 of 3 of its faction's Leaders;
//   2. gets a fixed core of 10 cheap cards;
//   3. makes 20 picks, each 1 card of 3, for a 30-card deck.
// Offers are steered:
//   - one of the three cards comes from the Leader's archetype when it can;
//   - offers favour the mana costs the deck is short of (target curve below);
//   - no card more than twice in the deck.
// Everything is seeded from the match seed and the seat, so a draft can be
// replayed. Bot seats draft automatically. Online rooms don't offer drafting yet.
//
// CornDraft.autoDraft(faction, seed) runs a whole bot draft without the UI,
// which the simulator uses to test drafted decks.
(function () {
  "use strict";

  if (!window.CARD_DB || !window.DECK_DB || !window.LEADER_DB || !window.CornLeaders) return;

  const PICKS = 20;
  const MAX_COPIES = 2;
  // The 20 picks aim for this many cards at each cost (the core adds 10 cheap cards on top).
  const CURVE_TARGET = { low: 5, three: 6, four: 4, high: 5 };
  const bucketOf = (card) => {
    const c = Number(card.cost) || 0;
    return c <= 2 ? "low" : c === 3 ? "three" : c === 4 ? "four" : "high";
  };
  const BUCKET_NAMES = { low: "1–2", three: "3", four: "4", high: "5+" };

  // A fixed core per faction: cheap bodies and one answer, so every drafted deck can play early.
  const CORE = {
    Humanum: ["humanum_legionnaire", "humanum_legionnaire", "humanum_longbowman", "humanum_longbowman", "humanum_shield_bearer",
      "humanum_vanguard_squire", "humanum_war_engineer", "humanum_holy_light", "humanum_pinning_shot", "humanum_null_edict"],
    Nereids: ["nereid_stalker", "nereid_stalker", "nereid_tidecaller", "nereid_tidecaller", "nereid_sentinel",
      "nereid_water_sprite", "nereid_wavewalker", "nereid_tidal_bolt", "nereid_coral_warden", "nereid_tidal_renewal"],
    Elphin: ["elphin_venomblade", "elphin_venomblade", "elphin_sylvan_archer", "elphin_sylvan_archer", "elphin_thorn_scout",
      "elphin_canopy_runner", "elphin_rootling_guard", "elphin_binding_roots", "elphin_thorn_volley", "elphin_verdant_mending"],
    Daemons: ["daemon_cinder_imp", "daemon_cinder_imp", "daemon_ember_whelp", "daemon_ember_whelp", "daemon_ashborn_thrall",
      "daemon_ashborn_thrall", "daemon_brimstone_brute", "daemon_hellfire_bolt", "daemon_hellfire_bolt", "daemon_searing_brand"]
  };

  // ---- seeded randomness ---------------------------------------------------------
  function hashString(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  function rng(seedText) {
    let a = hashString(seedText) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // ---- the draft itself (no UI) -------------------------------------------------------
  function factionPool(faction) {
    return Object.values(CARD_DB)
      .filter((c) => c && c.faction === faction && ["Unit", "Spell", "Artifact"].includes(c.type) && !c.forgedFrom && !c.draftHidden)
      .map((c) => c.id)
      .sort();
  }

  function createDraft(faction, seed) {
    const rand = rng(`${seed}|${faction}`);
    // v0.163: only the active Leaders (archived ones are not offered anywhere else either).
    const all = CornLeaders.leadersFor(faction);
    const live = all.filter((id) => !window.LEADER_DB?.[id]?.archived);
    const leaders = shuffle(live.length ? live : all, rand).slice(0, 3);
    return {
      faction, seed, rand,
      leaderOptions: leaders,
      leader: null,
      core: [...(CORE[faction] || [])].filter((id) => CARD_DB[id]),
      picks: [],
      offer: null
    };
  }

  function deckOf(draft) {
    return [...draft.core, ...draft.picks];
  }
  function copies(draft, id) {
    return deckOf(draft).filter((x) => x === id).length;
  }
  function neededBucket(draft) {
    const have = { low: 0, three: 0, four: 0, high: 0 };
    for (const id of draft.picks) have[bucketOf(CARD_DB[id])] += 1;
    let best = "low";
    let gap = -Infinity;
    for (const [bucket, target] of Object.entries(CURVE_TARGET)) {
      const g = (target - have[bucket]) / target;
      if (g > gap) { gap = g; best = bucket; }
    }
    return best;
  }

  function nextOffer(draft) {
    const archetype = LEADER_DB[draft.leader]?.archetype;
    const available = factionPool(draft.faction).filter((id) => copies(draft, id) < MAX_COPIES);
    const need = neededBucket(draft);
    const offer = [];
    const take = (list) => {
      const options = list.filter((id) => !offer.includes(id));
      if (!options.length) return false;
      offer.push(options[Math.floor(draft.rand() * options.length)]);
      return true;
    };
    // 1: from the Leader's archetype, preferring the cost the deck needs.
    const arch = available.filter((id) => CARD_DB[id].archetype === archetype);
    take(arch.filter((id) => bucketOf(CARD_DB[id]) === need)) || take(arch);
    // 2: any card at the needed cost.
    take(available.filter((id) => bucketOf(CARD_DB[id]) === need));
    // 3: Aldreth (Forgemother) is built around Artifacts, so every third offer
    // includes one; otherwise anything.
    const forge = LEADER_DB[draft.leader]?.keywords?.Forgemother && draft.picks.length % 3 === 0;
    (forge && take(available.filter((id) => CARD_DB[id].type === "Artifact"))) || take(available);
    while (offer.length < 3 && take(available)) { /* fill */ }
    draft.offer = shuffle(offer, draft.rand);
    return draft.offer;
  }

  function chooseLeader(draft, leaderId) {
    if (!draft.leaderOptions.includes(leaderId)) throw new Error("That Leader was not offered.");
    draft.leader = leaderId;
    nextOffer(draft);
  }
  function pick(draft, cardId) {
    if (!draft.offer?.includes(cardId)) throw new Error("That card was not offered.");
    draft.picks.push(cardId);
    draft.offer = draft.picks.length < PICKS ? nextOffer(draft) : null;
    return draft.offer;
  }
  const isDone = (draft) => !!draft.leader && draft.picks.length >= PICKS;

  // ---- bot drafting ---------------------------------------------------------------------
  function botScore(draft, id) {
    const card = CARD_DB[id];
    let score = typeof v058CardPriority === "function" ? v058CardPriority(card) : 0;
    if (score <= -9999) score = 60; // situational cards: the bot holds them in play, but they are still worth drafting
    if (card.archetype === LEADER_DB[draft.leader]?.archetype) score += 25;
    if (bucketOf(card) === neededBucket(draft)) score += 15;
    // Picks are mostly Units otherwise (the play priority favours bodies), and a deck
    // with no removal loses: take spells until the picks hold about 5 of them.
    const spells = draft.picks.filter((id) => CARD_DB[id].type === "Spell").length;
    if (card.type === "Spell" && spells < 5) score += 30;
    // Forgemother (Aldreth) makes Artifacts cheap: take a few.
    const artifacts = draft.picks.filter((id) => CARD_DB[id].type === "Artifact").length;
    if (card.type === "Artifact" && artifacts < 5 && LEADER_DB[draft.leader]?.keywords?.Forgemother) score += 35;
    // The bot can't use Expend abilities yet, so it leaves the engineers to people.
    if (card.keywords?.Expend) score -= 40;
    if (card.type === "Spell" && /damage|area/.test(JSON.stringify(card.effect || card.effects || ""))) score += 10;
    return score + draft.rand() * 6; // a little variety between bot drafts
  }
  function botLeader(draft) {
    return draft.leaderOptions[Math.floor(draft.rand() * draft.leaderOptions.length)];
  }
  function autoDraft(faction, seed, leaderId = null) {
    const draft = createDraft(faction, seed);
    chooseLeader(draft, leaderId && draft.leaderOptions.includes(leaderId) ? leaderId : botLeader(draft));
    while (!isDone(draft)) {
      const best = [...draft.offer].sort((a, b) => botScore(draft, b) - botScore(draft, a))[0];
      pick(draft, best);
    }
    return { faction, leader: draft.leader, cardIds: deckOf(draft), picks: [...draft.picks] };
  }

  // ---- setup screen ------------------------------------------------------------------------
  const DRAFT_VALUE = "__draft__";
  function addDraftOption(seat) {
    const deckEl = document.getElementById(`setup${seat}Deck`);
    if (!deckEl || [...deckEl.options].some((o) => o.value === DRAFT_VALUE)) return;
    const option = document.createElement("option");
    option.value = DRAFT_VALUE;
    option.textContent = "Draft a deck (pick a Leader, then 20 cards)";
    deckEl.appendChild(option);
  }
  const SEATS = ["P1", "P2", "P3", "P4", "P5", "P6"];
  if (typeof v026PopulateSetupDecks === "function") {
    const previousPopulateDecks = v026PopulateSetupDecks;
    v026PopulateSetupDecks = function (player) {
      const deckEl = document.getElementById(`setup${player}Deck`);
      const wasDraft = deckEl?.value === DRAFT_VALUE;
      const result = previousPopulateDecks.apply(this, arguments);
      addDraftOption(player);
      if (wasDraft && deckEl) deckEl.value = DRAFT_VALUE;
      return result;
    };
  }
  SEATS.forEach(addDraftOption);
  const setupScreen = document.getElementById("setupScreen");
  if (setupScreen) new MutationObserver(() => SEATS.forEach(addDraftOption)).observe(setupScreen, { childList: true, subtree: true });

  // v0.146: a drafted deck comes with the Leader picked in the draft, so the
  // Leader dropdown and portraits are locked while "Draft a deck" (or a
  // finished draft) is chosen for that seat.
  function leaderLocked(seat) {
    const deck = document.getElementById(`setup${seat}Deck`)?.value || "";
    return deck === DRAFT_VALUE || !!DECK_DB[deck]?.drafted;
  }
  function lockLeaderPickers() {
    for (const seat of SEATS) {
      const locked = leaderLocked(seat);
      const leaderEl = document.getElementById(`setup${seat}Leader`);
      if (leaderEl && locked) leaderEl.disabled = true;
      else if (leaderEl && leaderEl.dataset.draftLocked && !window.CornOnline?.session?.active) leaderEl.disabled = false;
      if (leaderEl) leaderEl.dataset.draftLocked = locked ? "1" : "";
      const roster = document.getElementById(`suRoster${seat}`);
      if (roster) {
        roster.classList.toggle("draft-locked", locked);
        roster.title = locked ? "Your Leader is chosen in the draft." : "";
        roster.querySelectorAll("button").forEach((b) => { b.disabled = locked; });
      }
    }
  }
  document.addEventListener("change", (event) => {
    if (/^setupP[1-6](Deck|Faction)$/.test(event.target?.id || "")) setTimeout(lockLeaderPickers, 0);
  });
  if (setupScreen) new MutationObserver(() => window.requestAnimationFrame(lockLeaderPickers)).observe(setupScreen, { childList: true, subtree: true });
  const lockStyle = document.createElement("style");
  lockStyle.textContent = `#setupScreen .su-roster.draft-locked { opacity: .45; pointer-events: none; filter: grayscale(.6); }`;
  document.head.appendChild(lockStyle);

  function seatIsBot(seat) {
    if (seat === "P1") return false;
    const controller = document.getElementById(`setup${seat}Controller`);
    const seatCount = Number(document.getElementById("setupSeatCount")?.value || 2);
    if (seatCount > 2 && controller) return controller.value === "bot";
    return seat === "P2" && document.getElementById("setupOpponentMode")?.value === "bot";
  }
  function draftingSeats() {
    const seatCount = Number(document.getElementById("setupSeatCount")?.value || 2);
    return SEATS.slice(0, Math.max(2, seatCount)).filter((seat) => document.getElementById(`setup${seat}Deck`)?.value === DRAFT_VALUE);
  }
  function registerDraftedDeck(seat, faction, leader, cardIds) {
    const id = `__draft_${seat}`;
    DECK_DB[id] = { id, name: `Drafted deck (${seat})`, faction, targetSize: cardIds.length, cardIds: [...cardIds], drafted: true };
    if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat);
    const deckEl = document.getElementById(`setup${seat}Deck`);
    if (deckEl) deckEl.value = id;
    const leaderEl = document.getElementById(`setup${seat}Leader`);
    if (leaderEl) {
      leaderEl.value = leader;
      leaderEl.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }

  // ---- draft screen ------------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    #draftOverlay { position: fixed; inset: 0; z-index: 9500; display: flex; flex-direction: column; gap: 14px; padding: 22px 28px;
      background: radial-gradient(ellipse at top, #2a2013 0%, #0f0b06 70%); color: #efe3c2; font: 14px/1.4 system-ui, sans-serif; overflow: auto; }
    #draftOverlay h2 { margin: 0; font: 600 22px Georgia, serif; color: #f2d488; }
    #draftOverlay .dr-sub { color: #c9b894; }
    #draftOverlay .dr-main { display: grid; grid-template-columns: 1fr 300px; gap: 22px; flex: 1; min-height: 0; }
    #draftOverlay .dr-offer { display: flex; gap: 18px; justify-content: center; align-items: flex-start; flex-wrap: wrap; }
    #draftOverlay .dr-card { width: 230px; border-radius: 14px; border: 2px solid #6b5630; background: #1b150c; cursor: pointer; overflow: hidden;
      box-shadow: 0 8px 24px #000a; transition: transform .12s, border-color .12s; text-align: left; color: inherit; padding: 0; font: inherit; }
    #draftOverlay .dr-card:hover, #draftOverlay .dr-card:focus-visible { transform: translateY(-4px); border-color: #f2d488; outline: none; }
    #draftOverlay .dr-art { width: 100%; height: 150px; object-fit: cover; display: block; background: #000; }
    #draftOverlay .dr-body { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 6px; }
    #draftOverlay .dr-name { font: 600 16px Georgia, serif; display: flex; justify-content: space-between; gap: 8px; }
    #draftOverlay .dr-cost { min-width: 26px; height: 26px; border-radius: 50%; background: #2f5fa8; color: #fff; display: grid; place-items: center; font: 700 14px system-ui; }
    #draftOverlay .dr-meta { font-size: 12px; color: #c9b894; display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    #draftOverlay .dr-chip { padding: 1px 7px; border-radius: 9px; background: #3a2f1a; border: 1px solid #6b5630; font-size: 11px; }
    #draftOverlay .dr-chip.match { background: #4a3a10; border-color: #f2d488; color: #ffe7a3; }
    #draftOverlay .dr-text { font-size: 13px; }
    #draftOverlay .dr-abilities { margin: 0; padding: 6px 8px; list-style: none; font-size: 11px; line-height: 1.35; color: #d8caa6; background: #ffffff0a; border-radius: 6px; display: flex; flex-direction: column; gap: 3px; }
    #draftOverlay .dr-abilities b { color: #f2d488; }
    #draftOverlay .dr-stats { font-weight: 700; }
    #draftOverlay .dr-flavour { font-size: 12px; font-style: italic; color: #a8987a; }
    #draftOverlay aside { background: #17120a; border: 1px solid #4a3b20; border-radius: 12px; padding: 14px; overflow: auto; }
    #draftOverlay aside h3 { margin: 0 0 6px; font: 600 15px Georgia, serif; color: #f2d488; }
    #draftOverlay .dr-curve { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; align-items: end; height: 90px; margin: 24px 0 14px; }
    #draftOverlay .dr-bar { background: #c99a3c; border-radius: 4px 4px 0 0; position: relative; min-height: 2px; }
    #draftOverlay .dr-bar span { position: absolute; top: -18px; left: 0; right: 0; text-align: center; font-size: 12px; }
    #draftOverlay .dr-bar-labels { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; font-size: 11px; color: #a8987a; text-align: center; margin-top: -10px; margin-bottom: 10px; }
    #draftOverlay .dr-list { list-style: none; margin: 0; padding: 0; font-size: 13px; }
    #draftOverlay .dr-list li { display: flex; justify-content: space-between; padding: 2px 0; border-bottom: 1px solid #ffffff10; }
    #draftOverlay .dr-list li.core { color: #a8987a; }
    #draftOverlay .dr-progress { height: 6px; border-radius: 3px; background: #3a2f1a; overflow: hidden; }
    #draftOverlay .dr-progress div { height: 100%; background: #f2d488; }
    #draftOverlay .dr-hint { font-size: 12px; color: #a8987a; text-align: center; }
    /* v0.168.2: tap a card to inspect it here, then confirm (playtest: "select the card, it appears on the right"). */
    #draftOverlay .dr-card.selected { border-color: #f2d488; box-shadow: 0 0 0 3px #f2d48866, 0 8px 24px #000a; transform: translateY(-4px); }
    #draftOverlay .dr-preview { border: 1px solid #c99a3c; border-radius: 12px; background: #20180c; padding: 0 0 12px; margin-bottom: 16px; overflow: hidden; }
    #draftOverlay .dr-preview img { width: 100%; height: 190px; object-fit: cover; display: block; background: #000; }
    #draftOverlay .dr-preview .dr-pv-body { padding: 10px 12px 0; display: flex; flex-direction: column; gap: 7px; }
    #draftOverlay .dr-preview .dr-name { font-size: 19px; }
    #draftOverlay .dr-preview .dr-text { font-size: 14px; }
    #draftOverlay .dr-preview .dr-abilities { font-size: 12px; }
    #draftOverlay .dr-pv-owned { font-size: 12px; color: #c9b894; }
    #draftOverlay .dr-pv-actions { display: flex; gap: 8px; padding: 10px 12px 0; position: sticky; bottom: -14px; background: linear-gradient(#20180c00, #20180c 30%); }
    @media (min-width: 981px) {
      #draftOverlay aside { position: sticky; top: 0; max-height: calc(100vh - 150px); align-self: start; }
      #draftOverlay .dr-preview { max-height: calc(100vh - 182px); overflow: auto; }
    }
    #draftOverlay .dr-confirm { flex: 1; padding: 10px 14px; border-radius: 10px; border: 1px solid #f2d488; background: linear-gradient(#5a4515, #3a2c10);
      color: #ffeec0; font: 700 15px system-ui, sans-serif; cursor: pointer; }
    #draftOverlay .dr-confirm:hover, #draftOverlay .dr-confirm:focus-visible { background: linear-gradient(#6c5418, #4a3812); outline: none; }
    #draftOverlay .dr-unselect { padding: 10px 12px; border-radius: 10px; border: 1px solid #6b5630; background: none; color: #c9b894; font: 600 13px system-ui, sans-serif; cursor: pointer; }
    #draftOverlay .dr-pv-empty { border: 1px dashed #6b5630; border-radius: 12px; padding: 14px; margin-bottom: 16px; color: #a8987a; font-size: 13px; text-align: center; }
    @media (max-width: 980px) {
      #draftOverlay .dr-pv-empty { display: none; }
      #draftOverlay .dr-preview { position: fixed; left: 10px; right: 10px; bottom: 10px; z-index: 9600; margin: 0; max-height: 62vh; overflow: auto;
        box-shadow: 0 -10px 30px #000c; }
      #draftOverlay .dr-preview img { height: 120px; }
    }
    @media (max-width: 980px) {
      #draftOverlay { padding: 14px; }
      #draftOverlay .dr-main { grid-template-columns: 1fr; }
      #draftOverlay .dr-offer { gap: 10px; flex-wrap: nowrap; }
      #draftOverlay .dr-card { width: auto; flex: 1 1 0; min-width: 0; }
      #draftOverlay .dr-art { height: 96px; }
      #draftOverlay .dr-flavour { display: none; }
    }
  `;
  document.head.appendChild(style);

  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const artOf = (card) => card.artOnlySrc || card.vanity?.art?.src || card.thumbnailSrc || "";
  function archetypeName(faction, tag) {
    return tag === "core" || !tag ? "Core" : (CornLeaders.ARCHETYPES[faction]?.[tag]?.name || tag);
  }

  // v0.143: explain each ability on the card (playtest: "abilities aren't shown in draft").
  const NAMES = { FirstStrike: "First Strike", AuraShield: "Aura: Shield", SlayerHeal: "Slayer: Heal", LastWishBlast: "Last Wish: Blast",
    LastWishIgnite: "Last Wish: Ignite", LastWishInferno: "Last Wish: Inferno", LastWishFlood: "Last Wish: Flood" };
  const kwName = (k) => NAMES[k] || k.replace(/([a-z])([A-Z])/g, "$1 $2");
  function kwText(k) {
    if (typeof v062KeywordText === "function") {
      const t = v062KeywordText(k);
      if (t && t !== "Keyword / ability.") return t;
    }
    return window.KEYWORD_DB?.[k]?.text || (typeof STATUS_RULES === "object" ? STATUS_RULES?.[k] : "") || "";
  }
  function abilitiesHtml(card) {
    // v0.180: the shared keyword inspector (keywords the card carries and those its text names).
    // (Until v0.213.1 some players still got the file from before this: see the ?v= rule in server/index.js.)
    const shared = window.CornTileLanguage?.keywordRows?.(card);
    if (shared != null) return shared ? `<ul class="dr-abilities">${shared}</ul>` : "";
    const rows = Object.keys(card.keywords || {}).filter((k) => card.keywords[k]).map((k) => {
      const t = kwText(k);
      return t ? `<li><b>${esc(kwName(k))}:</b> ${esc(t)}</li>` : "";
    }).join("");
    return rows ? `<ul class="dr-abilities">${rows}</ul>` : "";
  }

  function cardHtml(card, faction, leaderArchetype, isLeader = false) {
    const tag = card.archetype || "core";
    const match = !isLeader && tag === leaderArchetype;
    const stats = card.type === "Unit" || isLeader
      ? `<span class="dr-stats">${esc(card.attack)}/${esc(card.health)}</span> · Move ${esc(card.move)}${(card.range || 1) > 1 ? ` · Range ${esc(card.range)}` : ""}`
      : "";
    return `<button type="button" class="dr-card" data-id="${esc(card.id)}" data-faction="${esc(card.faction || faction)}" data-type="${esc(isLeader ? "Leader" : card.type)}">
      <img class="dr-art" src="${esc(artOf(card))}" alt="">
      <div class="dr-body">
        <div class="dr-name"><span>${esc(card.name)}</span>${isLeader ? "" : `<span class="dr-cost">${esc(card.cost)}</span>`}</div>
        <div class="dr-meta"><span>${esc(isLeader ? "Leader" : card.type)}</span>${stats ? `<span>${stats}</span>` : ""}
          <span class="dr-chip${match ? " match" : ""}">${esc(archetypeName(faction, tag))}${match ? " ★" : ""}</span></div>
        <div class="dr-text">${esc(card.text || "")}</div>
        ${abilitiesHtml(card)}
        ${isLeader ? `<div class="dr-text"><em>${esc(CornLeaders.ARCHETYPES[faction]?.[tag]?.text || "")}</em></div>` : ""}
        ${card.flavour ? `<div class="dr-flavour">“${esc(card.flavour)}”</div>` : ""}
      </div>
    </button>`;
  }

  function previewHtml(draft, id) {
    const choosingLeader = !draft.leader;
    const card = choosingLeader ? LEADER_DB[id] : CARD_DB[id];
    if (!card) return `<div class="dr-pv-empty">Tap a card to look at it here, then add it to your deck.</div>`;
    const leaderArch = LEADER_DB[draft.leader]?.archetype;
    const tag = card.archetype || "core";
    const match = !choosingLeader && tag === leaderArch;
    const stats = card.type === "Unit" || choosingLeader
      ? `<span class="dr-stats">${esc(card.attack)} Attack · ${esc(card.health)} Health</span> · Move ${esc(card.move)}${(card.range || 1) > 1 ? ` · Range ${esc(card.range)}` : ""}`
      : "";
    const owned = choosingLeader ? 0 : deckOf(draft).filter((x) => x === id).length;
    return `<section class="dr-preview" aria-label="Selected card">
      <img src="${esc(artOf(card))}" alt="">
      <div class="dr-pv-body">
        <div class="dr-name"><span>${esc(card.name)}</span>${choosingLeader ? "" : `<span class="dr-cost">${esc(card.cost)}</span>`}</div>
        <div class="dr-meta"><span>${esc(choosingLeader ? "Leader" : card.type)}</span>${stats ? `<span>${stats}</span>` : ""}
          <span class="dr-chip${match ? " match" : ""}">${esc(archetypeName(draft.faction, tag))}${match ? " ★ your Leader's style" : ""}</span></div>
        <div class="dr-text">${esc(card.text || "")}</div>
        ${abilitiesHtml(card)}
        ${choosingLeader ? `<div class="dr-text"><em>${esc(CornLeaders.ARCHETYPES[draft.faction]?.[tag]?.text || "")}</em></div>` : ""}
        ${card.flavour ? `<div class="dr-flavour">“${esc(card.flavour)}”</div>` : ""}
        ${choosingLeader ? "" : `<div class="dr-pv-owned">${owned ? `You have ${owned} in your deck already.` : "Not in your deck yet."}</div>`}
      </div>
      <div class="dr-pv-actions">
        <button type="button" class="dr-confirm">${choosingLeader ? `Lead with ${esc(card.name.split(",")[0])}` : "Add to deck"}</button>
        <button type="button" class="dr-unselect">Back</button>
      </div>
    </section>`;
  }

  function sideHtml(draft) {
    const deck = deckOf(draft);
    const curve = { low: 0, three: 0, four: 0, high: 0 };
    deck.forEach((id) => { curve[bucketOf(CARD_DB[id])] += 1; });
    const max = Math.max(1, ...Object.values(curve));
    const counts = {};
    deck.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
    const coreCounts = {};
    draft.core.forEach((id) => { coreCounts[id] = (coreCounts[id] || 0) + 1; });
    const rows = Object.entries(counts)
      .sort(([a], [b]) => (CARD_DB[a].cost - CARD_DB[b].cost) || CARD_DB[a].name.localeCompare(CARD_DB[b].name))
      .map(([id, n]) => `<li class="${coreCounts[id] === n ? "core" : ""}"><span>${esc(CARD_DB[id].cost)} · ${esc(CARD_DB[id].name)}</span><span>×${n}</span></li>`)
      .join("");
    const leader = LEADER_DB[draft.leader];
    return `<h3>${leader ? esc(leader.name) : "Choose your Leader"}</h3>
      ${leader ? `<div class="dr-sub">${esc(archetypeName(draft.faction, leader.archetype))} · ${esc(leader.text || "")}</div>` : `<div class="dr-sub">Your Leader decides which cards are offered most.</div>`}
      <h3 style="margin-top:14px">Deck: ${deck.length} / ${draft.core.length + PICKS}</h3>
      <div class="dr-curve">${Object.entries(curve).map(([b, n]) => `<div class="dr-bar" style="height:${Math.round((n / max) * 100)}%"><span>${n}</span></div>`).join("")}</div>
      <div class="dr-bar-labels">${Object.keys(curve).map((b) => `<span>${BUCKET_NAMES[b]}</span>`).join("")}</div>
      <ul class="dr-list">${rows}</ul>
      <div class="dr-hint" style="margin-top:8px">Grey rows are the fixed core.</div>`;
  }

  function runDraftUI(seat, faction, seed) {
    return new Promise((resolve, reject) => {
      const draft = createDraft(faction, seed);
      const overlay = document.createElement("div");
      overlay.id = "draftOverlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-label", `${seat} draft`);
      document.body.appendChild(overlay);
      const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
      let selected = null;
      function draw() {
        const choosingLeader = !draft.leader;
        const leaderArch = LEADER_DB[draft.leader]?.archetype;
        const options = choosingLeader ? draft.leaderOptions.map((id) => LEADER_DB[id]) : draft.offer.map((id) => CARD_DB[id]);
        const progress = choosingLeader ? 0 : draft.picks.length / PICKS;
        overlay.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px">
            <div><h2>${esc(seat)} · ${esc(faction)} draft</h2>
              <div class="dr-sub">${choosingLeader ? "Pick your Leader (1 of 3)." : `Pick ${draft.picks.length + 1} of ${PICKS}: choose 1 card. ★ marks your Leader's archetype.`}</div></div>
            <button type="button" class="dr-cancel" style="background:none;border:1px solid #6b5630;color:#c9b894;border-radius:8px;padding:6px 12px;cursor:pointer">Cancel draft</button>
          </div>
          <div class="dr-progress"><div style="width:${Math.round(progress * 100)}%"></div></div>
          <div class="dr-main">
            <div><div class="dr-offer">${options.map((c) => cardHtml(c, faction, leaderArch, choosingLeader)).join("")}</div>
              <p class="dr-hint">Tap a card to look at it, then confirm. Keys 1, 2 and 3 select, Enter confirms.</p></div>
            <aside>${previewHtml(draft, selected)}${sideHtml(draft)}</aside>
          </div>`;
        overlay.querySelector(".dr-cancel").onclick = () => { close(); reject(new Error("Draft cancelled.")); };
        overlay.querySelectorAll(".dr-card").forEach((button) => {
          if (button.dataset.id === selected) button.classList.add("selected");
          // Tapping the selected card again also confirms it.
          button.onclick = () => (button.dataset.id === selected ? choose(selected) : select(button.dataset.id));
        });
        overlay.querySelector(".dr-confirm")?.addEventListener("click", () => choose(selected));
        overlay.querySelector(".dr-unselect")?.addEventListener("click", () => select(null));
        (overlay.querySelector(".dr-confirm") || overlay.querySelector(".dr-card"))?.focus({ preventScroll: true });
      }
      function select(id) {
        selected = id;
        draw();
      }
      function choose(id) {
        if (!id) return;
        selected = null;
        if (!draft.leader) chooseLeader(draft, id);
        else pick(draft, id);
        if (isDone(draft)) {
          close();
          resolve({ faction, leader: draft.leader, cardIds: deckOf(draft), picks: [...draft.picks] });
        } else {
          draw();
        }
      }
      function onKey(event) {
        const n = Number(event.key);
        if (n >= 1 && n <= 3) {
          const id = (!draft.leader ? draft.leaderOptions : draft.offer)?.[n - 1];
          if (id) { event.preventDefault(); select(id); }
        } else if (event.key === "Enter" && selected && !event.target.closest?.(".dr-cancel, .dr-unselect")) {
          event.preventDefault();
          choose(selected);
        } else if (event.key === "Escape" && selected) {
          event.preventDefault();
          select(null);
        }
      }
      document.addEventListener("keydown", onKey);
      draw();
    });
  }

  // Start Match: draft first for every seat set to "Draft a deck", then start.
  let drafting = false;
  document.addEventListener("click", async (event) => {
    const button = event.target.closest?.("#setupStartBtn");
    if (!button || drafting) return;
    const seats = draftingSeats();
    if (!seats.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const session = window.CornOnline?.session;
    if (session?.active) {
      // v0.145: online, each player drafts on their own screen (online-lobby.js),
      // so the host only drafts their own seat; a remote seat still on "Draft a
      // deck" hasn't finished drafting yet.
      const waiting = seats.filter((seat) => seat !== session.assignedPlayer && !(session.botSeats || []).includes(seat));
      if (waiting.length) {
        window.CornOnlineLobby?.notice(`Waiting for ${waiting.join(", ")} to finish drafting.`);
        return;
      }
    }
    drafting = true;
    try {
      const baseSeed = (document.getElementById("setupTerrainSeed")?.value || "corn").trim();
      for (const seat of seats) {
        const faction = document.getElementById(`setup${seat}Faction`)?.value;
        const seed = `${baseSeed}|${seat}`;
        const result = seatIsBot(seat) ? autoDraft(faction, seed) : await runDraftUI(seat, faction, seed);
        registerDraftedDeck(seat, result.faction, result.leader, result.cardIds);
      }
      startConfiguredMatch(readSetupConfig());
      if (window.CornOnline?.session?.active) window.CornOnline.commitNow("setupStartBtn");
      const summary = seats.map((seat) => `${seat}: ${LEADER_DB[document.getElementById(`setup${seat}Leader`)?.value]?.name || "?"}`).join(" · ");
      setMessage(`Drafted decks ready. ${summary}`);
    } catch (error) {
      setMessage(error.message || "Draft cancelled.");
    } finally {
      drafting = false;
      // Put the seats back on "Draft a deck" for the next match.
      for (const seat of seats) {
        if (typeof v026PopulateSetupDecks === "function") v026PopulateSetupDecks(seat);
        const deckEl = document.getElementById(`setup${seat}Deck`);
        if (deckEl) deckEl.value = DRAFT_VALUE;
      }
    }
  }, true);

  window.CornDraft = { version: "0.168.2", leaderLocked, lockLeaderPickers, runDraftUI, registerDraftedDeck, DRAFT_VALUE, PICKS, CORE, CURVE_TARGET, createDraft, chooseLeader, pick, nextOffer, isDone, deckOf, autoDraft, factionPool };
})();
