// v0.190.0: card packs, pack opening and the collection (a first version, saved in this browser).
// The user (25 Dec 2026): "This will just be us getting it ready."
// - Nothing here limits decks yet: every card stays free in deckbuilding. The collection is saved in
//   this browser only, so it is a preview until accounts and a server collection exist.
// - A pack holds 5 cards: 3 Common; 1 foiled card that starts Common and may roll up a rarity; and
//   1 Renowned that may roll up to Fabled or Legendary and may come foiled. Plus card dust and
//   cosmetic dust (for later: dust buys a chosen card, cosmetic dust buys looks).
// - Duplicates are all kept (the user: "Keep everything").
// - Earning (a mix, as the user chose): Versus Bot and online wins give Seeds up to a daily cap, a
//   daily quest gives Seeds, and every Harvest Run boss beaten gives a pack. 100 Seeds buy a pack.
//   New players start with nothing (decided 22 Dec 2026), only the free Leader decks.
// - The opening (the user: "they tear the packs, cards flip, they have an animation if they're foiled or
//   legendary/fabled. The cards should be full art with Name overlay they click to inspect"): drag across
//   the pack's top to tear it, the cards rise out face down, click to turn each over (Fabled and Legendary
//   backs glow first), foil and Fabled/Legendary reveals have their own effects, and any card turned over
//   (or in the collection) opens a big inspect view on click.
(() => {
  "use strict";
  const VERSION = "0.217.1";
  const KEY = "cornCollectionV1";
  const PACK_PRICE = 100, WIN_SEEDS = 25, WINS_PER_DAY = 4, QUEST_SEEDS = 50;
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  const TIERS = ["common", "renowned", "fabled", "legendary"];
  const TIER_NAME = { common: "Common", renowned: "Renowned", fabled: "Fabled", legendary: "Legendary" };
  const FAC_COLOR = { Humanum: "#e7c76a", Nereids: "#5fd6e0", Elphin: "#8fe36a", Sylphs: "#a9c8ff", Daemons: "#ff6a3a", Duneborn: "#e8b864", Dwarves: "#e0935a" };
  // Published odds (the plan: odds are shown to players).
  const ODDS = {
    foiled: { legendary: 0.015, fabled: 0.06, renowned: 0.2 },   // else Common; always foiled
    rare: { legendary: 0.04, fabled: 0.18 },                       // else Renowned
    rareFoil: 0.1
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (id) => document.getElementById(id);

  // ---- storage ---------------------------------------------------------------------------------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const blank = () => ({ v: 1, seeds: 0, packs: 0, cardDust: 0, cosmeticDust: 0, cards: {}, opened: 0, day: { key: today(), wins: 0, quest: false } });
  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
    s = s && s.v === 1 ? s : blank();
    if (!s.day || s.day.key !== today()) s.day = { key: today(), wins: 0, quest: false };
    return s;
  }
  let col = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(col)); } catch {} badge(); };
  const fresh = () => { if (col.day.key !== today()) { col.day = { key: today(), wins: 0, quest: false }; save(); } };

  // ---- the card pool: every deck card of the seven factions ------------------------------------
  let poolCache = null;
  function pool() {
    if (poolCache) return poolCache;
    const db = window.CARD_DB || {};
    const all = Object.values(db).filter((c) => c && FACTIONS.includes(c.faction) && ["Unit", "Spell", "Artifact"].includes(c.type)
      && !c.token && !c.summonOnly && !c.draftHidden && !c.harvestRun && !c.forgedFrom);
    const byTier = { common: [], renowned: [], fabled: [], legendary: [] };
    for (const c of all) (byTier[tierOf(c.id)] || byTier.common).push(c.id);
    return (poolCache = { all: all.map((c) => c.id), byTier });
  }
  const tierOf = (id) => window.CornRarity?.of?.(id) || "common";
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const card = (id) => window.CARD_DB?.[id] || {};
  const thumb = (c) => c?.vanity?.thumbnail?.src || c?.thumbnailSrc || c?.vanity?.art?.src || c?.artOnlySrc || "";
  const bigArt = (c) => c?.vanity?.art?.src || c?.artOnlySrc || c?.artSrc || thumb(c);

  // ---- rolling a pack ----------------------------------------------------------------------------
  function rollTier(table, base) {
    const r = Math.random();
    let acc = 0;
    for (const t of ["legendary", "fabled", "renowned"]) { if (table[t] == null) continue; acc += table[t]; if (r < acc) return t; }
    return base;
  }
  function rollPack() {
    const P = pool().byTier;
    const out = [];
    const taken = new Set();
    const draw = (tier) => {
      const list = P[tier].filter((id) => !taken.has(id));
      const id = pick(list.length ? list : P[tier]);
      taken.add(id);
      return id;
    };
    for (let i = 0; i < 3; i++) out.push({ id: draw("common"), foil: false, slot: "common" });
    out.push({ id: draw(rollTier(ODDS.foiled, "common")), foil: true, slot: "foiled" });
    out.push({ id: draw(rollTier(ODDS.rare, "renowned")), foil: Math.random() < ODDS.rareFoil, slot: "rare" });
    const dust = { card: 5 + Math.floor(Math.random() * 11), cosmetic: Math.floor(Math.random() * 11) };
    return { cards: out, dust };
  }
  // Opening takes the pack and adds the cards at once, so a closed tab never loses a pack's cards.
  // v0.191.1: test: the unlimited Test pack in the collection. It opens like a real pack but
  // uses no pack and adds nothing to the collection or dust, so the real numbers stay true.
  function openPack(forced, test) {
    if (!test && col.packs <= 0) return null;
    const p = forced || rollPack(); // forced: a fixed pack, for testing the reveals
    if (test) { for (const c of p.cards) c.isNew = !(col.cards[c.id]?.[0] > 0); p.test = true; return p; }
    col.packs -= 1;
    col.opened += 1;
    for (const c of p.cards) {
      const e = col.cards[c.id] || [0, 0];
      c.isNew = e[0] === 0;
      e[0] += 1; if (c.foil) e[1] += 1;
      col.cards[c.id] = e;
    }
    col.cardDust += p.dust.card;
    col.cosmeticDust += p.dust.cosmetic;
    save();
    return p;
  }

  // ---- earning -----------------------------------------------------------------------------------
  const QUESTS = FACTIONS.map((f) => ({ faction: f, text: `Win a match as ${["Nereids", "Sylphs", "Daemons", "Duneborn", "Dwarves"].includes(f) ? "the " : ""}${f}` }));
  function quest() { const d = new Date(); const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5); return QUESTS[n % QUESTS.length]; }
  // A win against the bot or online. Returns what it earned, for the Victory screen.
  function rewardWin(faction) {
    fresh();
    const got = [];
    if (col.day.wins < WINS_PER_DAY) { col.day.wins += 1; col.seeds += WIN_SEEDS; got.push(`+${WIN_SEEDS} Seeds (win ${col.day.wins} of ${WINS_PER_DAY} today)`); }
    else got.push(`Today's win Seeds are all collected (${WINS_PER_DAY} of ${WINS_PER_DAY}); more tomorrow`);
    const q = quest();
    if (!col.day.quest && faction === q.faction) { col.day.quest = true; col.seeds += QUEST_SEEDS; got.push(`Daily quest done: ${q.text}. +${QUEST_SEEDS} Seeds`); }
    save();
    return got;
  }
  function earn(kind) {
    if (kind === "boss") { col.packs += 1; save(); toast("Boss beaten: +1 Harvest Pack"); }
  }
  function buy() {
    if (col.seeds < PACK_PRICE) return false;
    col.seeds -= PACK_PRICE; col.packs += 1; save(); return true;
  }

  // ---- wins: hook the Victory screen ------------------------------------------------------------
  function viewerSeat() {
    const online = window.CornOnline?.session;
    if (online?.active && online.roomStarted) return { seat: online.assignedPlayer, mode: "online" };
    const bots = String(state?.matchSetup?.botControls || "").split(/[,\s]+/).filter(Boolean);
    if (bots.length) return { seat: Object.keys(state.players || {}).find((s) => !bots.includes(s)) || null, mode: "bot" };
    return null; // local 2-player on one screen earns nothing (it could be farmed)
  }
  const rewarded = new Set();
  function onVictory(winner) {
    try {
      if (window.CORN_TRIAL_RUN || window.CornSim?.state?.running || state?.matchSetup?.harvestRun || state?.matchSetup?.puzzle) return;
      const v = viewerSeat();
      if (!v || !v.seat) return;
      const sameSide = v.seat === winner || (!!state.teams && typeof isFoe === "function" && !isFoe(v.seat, winner));
      if (!sameSide) return;
      const key = `${state.matchSetup?.createdAt || ""}|${winner}`;
      if (rewarded.has(key)) return;
      rewarded.add(key);
      const got = rewardWin(state.players?.[v.seat]?.faction);
      const box = document.querySelector("#vicScreen .vic-stats");
      if (box) box.insertAdjacentHTML("afterend", `<div class="pk-vic"><b>🌽 Rewards</b>${got.map((g) => `<span>${esc(g)}</span>`).join("")}
        <button type="button" data-pk-open="1">Packs: ${col.packs} · ${col.seeds} Seeds</button></div>`);
    } catch (e) { console.warn("Packs reward:", e); }
  }
  function hookVictory() {
    const V = window.CornVictory;
    if (!V || V.show.__pk) return !!V;
    const prev = V.show;
    V.show = function (winner) { const r = prev.apply(this, arguments); onVictory(winner); return r; };
    V.show.__pk = true;
    return true;
  }

  // ---- styles ------------------------------------------------------------------------------------
  function styles() {
    if ($("pkStyles")) return;
    const st = document.createElement("style");
    st.id = "pkStyles";
    st.textContent = `
    #packsScreen { position: fixed; inset: 0; z-index: 9900; overflow: auto; color: #f3e7c9; font-family: inherit;
      background: radial-gradient(ellipse at 50% 30%, rgba(60,40,12,.55), rgba(8,6,3,.96) 70%), url("assets/harvest/hr_scene_title.webp") center / cover; }
    #packsScreen[hidden] { display: none; }
    #packsScreen .pk-wrap { max-width: 1120px; margin: 0 auto; padding: 22px 18px 60px; }
    #packsScreen h2 { font-family: Georgia, serif; color: #e9c25e; margin: 0 0 4px; font-size: 30px; letter-spacing: .02em; }
    #packsScreen .pk-top { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin-bottom: 14px; }
    #packsScreen .pk-chip { background: rgba(20,14,6,.8); border: 1px solid rgba(233,194,94,.4); border-radius: 999px; padding: 6px 12px; font-size: 14px; }
    #packsScreen .pk-chip b { color: #f6d77a; }
    #packsScreen button, #pkOpen button, #pkInspect button { font: inherit; cursor: pointer; border-radius: 8px; border: 1px solid rgba(233,194,94,.6); background: linear-gradient(#3a2a10, #22180a); color: #f6e3b0; padding: 8px 14px; }
    #packsScreen button:hover:not(:disabled), #pkOpen button:hover, #pkInspect button:hover { filter: brightness(1.2); }
    #packsScreen button:disabled { opacity: .45; cursor: default; }
    #packsScreen button.ghost { background: rgba(0,0,0,.35); }
    #packsScreen .pk-close { margin-left: auto; }
    #packsScreen .pk-main { display: grid; grid-template-columns: minmax(240px, 320px) 1fr; gap: 22px; align-items: start; }
    @media (max-width: 760px) { #packsScreen .pk-main { grid-template-columns: 1fr; } }
    #packsScreen .pk-panel { background: rgba(14,10,5,.78); border: 1px solid rgba(233,194,94,.28); border-radius: 12px; padding: 14px 16px; }
    #packsScreen .pk-panel h3 { margin: 0 0 8px; font-family: Georgia, serif; color: #e9c25e; font-size: 17px; }
    #packsScreen .pk-panel p, #packsScreen .pk-panel li { font-size: 13.5px; line-height: 1.45; opacity: .9; }
    #packsScreen .pk-panel ul { margin: 6px 0 0; padding-left: 18px; }
    #packsScreen .pk-note { font-size: 12.5px; opacity: .7; }
    /* the pack */
    .pk-pack { position: relative; width: 190px; height: 290px; margin: 6px auto 14px; border-radius: 10px; cursor: pointer; touch-action: none; user-select: none;
      background: linear-gradient(150deg, #6b4a12 0%, #e9c25e 22%, #7a5513 40%, #f6dd8c 58%, #8a5f17 76%, #3a270a 100%);
      box-shadow: 0 18px 40px rgba(0,0,0,.6), inset 0 0 0 3px rgba(40,26,6,.7), inset 0 0 0 6px rgba(255,236,170,.35); transition: transform .25s; }
    #packsScreen .pk-pack:hover { transform: translateY(-4px) rotate(-1deg); }
    .pk-pack.off { cursor: default; filter: grayscale(.8) brightness(.6); }
    .pk-pack .pk-art { position: absolute; inset: 34px 16px 64px; border-radius: 6px; background: center / cover no-repeat; box-shadow: inset 0 0 0 2px rgba(40,26,6,.8); }
    .pk-pack .pk-name { position: absolute; left: 0; right: 0; bottom: 18px; text-align: center; font-family: Georgia, serif; font-weight: bold; color: #2a1a04; font-size: 19px; text-shadow: 0 1px 0 rgba(255,240,190,.7); }
    .pk-pack .pk-name small { display: block; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; }
    .pk-pack .pk-strip { position: absolute; left: 0; right: 0; top: 0; height: 26px; border-radius: 10px 10px 0 0; transform-origin: 0% 100%;
      background: repeating-linear-gradient(90deg, rgba(40,26,6,.5) 0 6px, rgba(255,236,170,.25) 6px 12px), linear-gradient(#b98a2c, #8a6119); }
    .pk-pack .pk-rip { position: absolute; left: 0; top: 22px; height: 8px; width: 0; pointer-events: none;
      background: radial-gradient(circle at 50% 50%, #fff6d0, #ffd36a 40%, transparent 72%); filter: blur(1px);
      -webkit-mask: repeating-linear-gradient(90deg, #000 0 5px, transparent 5px 7px); }
    .pk-pack .pk-shine { position: absolute; inset: 0; border-radius: 10px; pointer-events: none; overflow: hidden; }
    .pk-pack .pk-shine::after { content: ""; position: absolute; top: -40%; left: -60%; width: 50%; height: 180%; transform: rotate(20deg);
      background: linear-gradient(90deg, transparent, rgba(255,255,255,.45), transparent); animation: pkShine 3.2s ease-in-out infinite; }
    @keyframes pkShine { 0%, 55% { left: -60%; } 100% { left: 130%; } }
    .pk-count { position: absolute; top: -10px; right: -10px; background: #b3261e; color: #fff; border-radius: 999px; min-width: 30px; height: 30px; display: grid; place-items: center; font-weight: bold; box-shadow: 0 2px 6px rgba(0,0,0,.6); }
    /* opening */
    #pkOpen { position: fixed; inset: 0; z-index: 9950; display: grid; place-items: center; overflow: auto;
      background: radial-gradient(circle at 50% 45%, rgba(58,40,10,.96), rgba(4,3,1,.98) 70%); }
    #pkOpen .pk-stage { display: flex; flex-direction: column; align-items: center; gap: 16px; width: min(1180px, 96vw); padding: 20px 0 40px; }
    #pkOpen .pk-hint { opacity: .85; font-size: 15px; text-align: center; min-height: 22px; }
    #pkOpen .pk-holder { position: relative; }
    #pkOpen .pk-pack { width: 230px; height: 350px; animation: pkIdle 1.8s ease-in-out infinite; }
    #pkOpen .pk-pack .pk-art { inset: 40px 18px 76px; }
    #pkOpen .pk-pack.drag { animation: none; }
    #pkOpen .pk-pack .pk-grab { position: absolute; left: -6px; top: 4px; width: 26px; height: 26px; border-radius: 50%; border: 2px dashed rgba(255,245,210,.9);
      animation: pkGrab 1.4s ease-in-out infinite; pointer-events: none; }
    @keyframes pkGrab { 0% { transform: translateX(0); opacity: 0; } 20% { opacity: 1; } 80% { transform: translateX(200px); opacity: 1; } 100% { transform: translateX(210px); opacity: 0; } }
    #pkOpen .pk-pack.drag .pk-grab { display: none; }
    @keyframes pkIdle { 50% { transform: translateY(-6px) rotate(1deg); } }
    #pkOpen .pk-pack.torn { animation: pkShake .35s linear; }
    @keyframes pkShake { 0%,100% { transform: none; } 25% { transform: rotate(-3deg) scale(1.03); } 50% { transform: rotate(3deg) scale(1.05); } 75% { transform: rotate(-2deg) scale(1.04); } }
    #pkOpen .pk-pack.torn .pk-strip { animation: pkTear .5s ease-in forwards; }
    @keyframes pkTear { to { transform: translate(180px, -160px) rotate(40deg); opacity: 0; } }
    #pkOpen .pk-pack .pk-spill { position: absolute; left: 6%; right: 6%; top: -30px; height: 70px; border-radius: 50%; pointer-events: none; opacity: 0;
      background: radial-gradient(ellipse at 50% 70%, rgba(255,240,190,.95), rgba(255,200,90,.5) 40%, transparent 70%); filter: blur(4px); }
    #pkOpen .pk-pack.torn .pk-spill { animation: pkSpill 1s ease-out .2s forwards; }
    @keyframes pkSpill { 30% { opacity: 1; } 100% { opacity: 0; transform: scaleY(2.4) translateY(-30px); } }
    #pkOpen .pk-pack.gone { animation: pkGone .45s ease-in forwards; }
    @keyframes pkGone { to { transform: translateY(90px) scale(.75); opacity: 0; } }
    #pkOpen .pk-row { display: flex; gap: 16px; justify-content: center; flex-wrap: wrap; perspective: 1400px; }
    #pkOpen .pk-slot { width: clamp(150px, 17vw, 210px); aspect-ratio: 7 / 10; position: relative; cursor: pointer; opacity: 0; transform: translateY(160px) scale(.6); transition: opacity .4s, transform .5s cubic-bezier(.2,.9,.3,1.2); }
    #pkOpen .pk-slot.in { opacity: 1; transform: none; }
    #pkOpen .pk-flip { position: absolute; inset: 0; transform-style: preserve-3d; transition: transform .7s cubic-bezier(.2,.8,.2,1); }
    #pkOpen .pk-slot.up .pk-flip { transform: rotateY(180deg); }
    #pkOpen .pk-slot.up.big .pk-flip { transition-duration: 1.1s; }
    #pkOpen .pk-face, #pkOpen .pk-back { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; border-radius: 14px; }
    #pkOpen .pk-face { transform: rotateY(180deg); }
    #pkOpen .pk-back { background: radial-gradient(circle at 50% 40%, #4a3510, #1a1206 75%); box-shadow: inset 0 0 0 3px #8a6420, inset 0 0 0 8px rgba(0,0,0,.5), inset 0 0 0 10px rgba(233,194,94,.4), 0 10px 24px rgba(0,0,0,.6);
      display: grid; place-items: center; font-size: 52px; color: rgba(233,194,94,.6); }
    #pkOpen .pk-slot:not(.up):hover .pk-back { filter: brightness(1.25); }
    #pkOpen .pk-slot:not(.up):hover { transform: translateY(-6px); }
    #pkOpen .pk-slot.glow-renowned:not(.up) .pk-back { box-shadow: inset 0 0 0 3px #c9d3e0, 0 0 22px 4px rgba(200,215,235,.5); }
    #pkOpen .pk-slot.glow-fabled:not(.up) .pk-back { box-shadow: inset 0 0 0 3px #e9c25e, 0 0 32px 9px rgba(233,194,94,.7); animation: pkPulse 1.2s ease-in-out infinite; }
    #pkOpen .pk-slot.glow-legendary:not(.up) .pk-back { box-shadow: inset 0 0 0 3px var(--fc), 0 0 48px 16px var(--fc); animation: pkPulse .8s ease-in-out infinite, pkTremble .25s linear infinite; }
    @keyframes pkPulse { 50% { filter: brightness(1.4); } }
    @keyframes pkTremble { 25% { translate: 1px 0; } 75% { translate: -1px 0; } }
    #pkOpen .pk-slot .pk-tag { position: absolute; left: 50%; bottom: -28px; transform: translateX(-50%); font-size: 13px; white-space: nowrap; opacity: 0; transition: opacity .3s .5s; }
    #pkOpen .pk-slot.up .pk-tag { opacity: 1; }
    #pkOpen .pk-tag b.new { background: #2e7d32; color: #fff; padding: 1px 6px; border-radius: 4px; margin-right: 5px; font-size: 11.5px; }
    #pkOpen .pk-tag .t-renowned { color: #d6dde8; } #pkOpen .pk-tag .t-fabled { color: #f3cf6a; } #pkOpen .pk-tag .t-legendary { color: #ffae52; font-weight: bold; }
    /* reveal effects */
    #pkOpen .pk-rays { position: absolute; inset: -55%; pointer-events: none; z-index: -1; opacity: 0; border-radius: 50%;
      background: repeating-conic-gradient(from 0deg, var(--rc) 0deg 7deg, transparent 7deg 22deg);
      -webkit-mask: radial-gradient(circle, #000 18%, transparent 68%); mask: radial-gradient(circle, #000 18%, transparent 68%); }
    #pkOpen .pk-slot.fx-fabled .pk-rays, #pkOpen .pk-slot.fx-legendary .pk-rays { animation: pkRays 2.4s ease-out forwards, pkSpin 9s linear infinite; }
    #pkOpen .pk-slot.fx-legendary .pk-rays { inset: -85%; animation: pkRaysL 3.2s ease-out forwards, pkSpin 7s linear infinite; }
    @keyframes pkRays { 0% { opacity: 0; } 15% { opacity: .9; } 100% { opacity: .25; } }
    @keyframes pkRaysL { 0% { opacity: 0; } 12% { opacity: 1; } 100% { opacity: .45; } }
    @keyframes pkSpin { to { rotate: 360deg; } }
    #pkOpen .pk-slot.fx-legendary { z-index: 3; animation: pkRise 1.4s cubic-bezier(.2,.9,.3,1.1); }
    @keyframes pkRise { 0% { transform: none; } 35% { transform: translateY(-40px) scale(1.22); } 100% { transform: none; } }
    #pkOpen .pk-slot.fx-fabled { animation: pkPop .8s cubic-bezier(.2,.9,.3,1.3); }
    @keyframes pkPop { 40% { transform: scale(1.12); } 100% { transform: none; } }
    #pkOpen .pk-spark { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; border-radius: 50%; background: var(--rc); box-shadow: 0 0 8px 2px var(--rc); pointer-events: none; z-index: 4;
      animation: pkSpark var(--d, 1s) ease-out forwards; }
    @keyframes pkSpark { from { transform: translate(-50%, -50%); opacity: 1; } to { transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))); opacity: 0; } }
    #pkOpen .pk-flash { position: fixed; inset: 0; pointer-events: none; z-index: 5; animation: pkFlash 1.1s ease-out forwards; }
    @keyframes pkFlash { from { opacity: 1; } to { opacity: 0; } }
    #pkOpen.shake .pk-stage { animation: pkQuake .5s linear; }
    @keyframes pkQuake { 20% { transform: translate(-6px, 3px); } 40% { transform: translate(5px, -4px); } 60% { transform: translate(-4px, 2px); } 80% { transform: translate(3px, -1px); } }
    #pkOpen .pk-banner { position: fixed; left: 50%; top: 12%; transform: translateX(-50%); z-index: 6; pointer-events: none; font: 700 clamp(26px, 5vw, 54px) Georgia, serif; letter-spacing: .12em; text-transform: uppercase;
      color: #fff3cf; text-shadow: 0 0 18px var(--rc), 0 0 40px var(--rc); animation: pkBanner 2.2s ease-out forwards; }
    @keyframes pkBanner { 0% { opacity: 0; transform: translateX(-50%) scale(.6); } 15% { opacity: 1; transform: translateX(-50%) scale(1.08); } 70% { opacity: 1; transform: translateX(-50%) scale(1); } 100% { opacity: 0; } }
    #pkOpen .pk-btns { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 22px; }
    #pkOpen .pk-dust { font-size: 14px; opacity: .9; }
    /* a card: full art with its name over it (living-card.js) */
    .pk-cardwrap { position: relative; width: 100%; height: 100%; }
    .pk-cardwrap .lc-card { width: 100%; height: 100%; aspect-ratio: auto; box-shadow: 0 12px 28px rgba(0,0,0,.6); }
    .pk-cardwrap .pk-cost { position: absolute; top: 5%; left: 6%; z-index: 8; width: 13%; aspect-ratio: 1; min-width: 20px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #6fa0ff, #2f5fb3 60%, #1b3a74);
      color: #fff; display: grid; place-items: center; font: 700 clamp(11px, 1.3vw, 16px) Georgia, serif; box-shadow: 0 0 0 2px rgba(0,0,0,.55), 0 2px 6px rgba(0,0,0,.6); }
    .pk-cardwrap.foil::after { content: ""; position: absolute; inset: 0; border-radius: 14px; pointer-events: none; z-index: 7; mix-blend-mode: color-dodge; opacity: .5;
      background: linear-gradient(115deg, transparent 18%, rgba(255,80,80,.55) 28%, rgba(255,220,80,.55) 36%, rgba(80,255,140,.55) 44%, rgba(80,180,255,.55) 52%, rgba(200,90,255,.55) 60%, transparent 70%);
      background-size: 260% 260%; animation: pkFoil 3.6s linear infinite; }
    @keyframes pkFoil { from { background-position: 0% 0%; } to { background-position: 260% 260%; } }
    .pk-cardwrap.foil-reveal::before { content: ""; position: absolute; inset: -4px; border-radius: 16px; pointer-events: none; z-index: 9;
      background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.95) 45%, rgba(255,200,255,.7) 50%, rgba(160,240,255,.7) 55%, transparent 70%); background-size: 300% 100%;
      mix-blend-mode: screen; animation: pkSweep 1.1s ease-out forwards; }
    @keyframes pkSweep { from { background-position: 120% 0; opacity: 1; } to { background-position: -40% 0; opacity: 0; } }
    .pk-cardwrap .pk-foiltag { position: absolute; top: 5%; right: 6%; z-index: 8; font: 700 11px system-ui, sans-serif; background: rgba(0,0,0,.6); border-radius: 5px; padding: 2px 6px; color: #ffe9a8; letter-spacing: .04em; }
    /* collection */
    #packsScreen .pk-tabs { display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0 12px; }
    #packsScreen .pk-tabs button.on { background: linear-gradient(#7a5a1a, #4a3510); }
    #packsScreen .pk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 16px 12px; }
    #packsScreen .pk-cell { position: relative; aspect-ratio: 7 / 10; cursor: pointer; transition: transform .15s; }
    #packsScreen .pk-cell:hover { transform: translateY(-4px); }
    #packsScreen .pk-tile { position: absolute; inset: 0; border-radius: 12px; overflow: hidden; background: #1b140a center / cover no-repeat; box-shadow: 0 0 0 2px #5a4318, 0 8px 18px rgba(0,0,0,.55); }
    #packsScreen .pk-tile.renowned { box-shadow: 0 0 0 2px #c9d3e0, 0 8px 18px rgba(0,0,0,.55); }
    #packsScreen .pk-tile.fabled { box-shadow: 0 0 0 3px #e9c25e, 0 0 12px rgba(233,194,94,.35), 0 8px 18px rgba(0,0,0,.55); }
    #packsScreen .pk-tile.legendary { box-shadow: 0 0 0 3px var(--fc), 0 0 16px var(--fc), 0 8px 18px rgba(0,0,0,.55); }
    #packsScreen .pk-tile .pk-tn { position: absolute; left: 0; right: 0; bottom: 0; padding: 22px 8px 8px; font: 700 13px/1.15 Georgia, serif; color: #fbeec4; text-align: center;
      background: linear-gradient(transparent, rgba(8,5,2,.88) 55%); }
    #packsScreen .pk-tile .pk-tn small { display: block; font: 600 9.5px system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; opacity: .8; }
    #packsScreen .pk-cell.missing .pk-tile { filter: grayscale(1) brightness(.62) contrast(.9); opacity: .55; }
    #packsScreen .pk-cell.foil .pk-tile::after { content: ""; position: absolute; inset: 0; mix-blend-mode: color-dodge; opacity: .45; pointer-events: none;
      background: linear-gradient(115deg, transparent 18%, rgba(255,80,80,.55) 28%, rgba(255,220,80,.55) 36%, rgba(80,255,140,.55) 44%, rgba(80,180,255,.55) 52%, rgba(200,90,255,.55) 60%, transparent 70%);
      background-size: 260% 260%; animation: pkFoil 3.6s linear infinite; }
    #packsScreen .pk-n { position: absolute; bottom: -9px; left: 50%; transform: translateX(-50%); background: #2a1d08; border: 1px solid #e9c25e; color: #f6d77a; border-radius: 999px; padding: 0 8px; font-size: 12px; font-weight: bold; white-space: nowrap; z-index: 2; }
    #packsScreen .pk-bar { height: 8px; background: rgba(255,255,255,.1); border-radius: 99px; overflow: hidden; margin: 6px 0 2px; } #packsScreen .pk-bar i { display: block; height: 100%; background: linear-gradient(90deg, #8a6420, #f3cf6a); }
    /* inspect */
    #pkInspect { position: fixed; inset: 0; z-index: 9990; display: grid; place-items: center; background: rgba(0,0,0,.82); padding: 16px; overflow: auto; }
    #pkInspect .pk-ibox { display: flex; gap: 26px; align-items: center; max-width: 920px; width: 100%; flex-wrap: wrap; justify-content: center; }
    #pkInspect .pk-ibig { width: min(380px, 80vw); aspect-ratio: 7 / 10; animation: pkZoom .35s cubic-bezier(.2,.9,.3,1.2); }
    @keyframes pkZoom { from { transform: scale(.7); opacity: 0; } }
    #pkInspect .pk-itext { flex: 1 1 280px; max-width: 420px; background: rgba(20,14,6,.92); border: 1px solid rgba(233,194,94,.4); border-radius: 12px; padding: 16px 18px; color: #f3e7c9; }
    #pkInspect h3 { margin: 0; font: 700 24px Georgia, serif; color: #f3cf6a; }
    #pkInspect .pk-itype { opacity: .8; font-size: 13.5px; margin: 3px 0 10px; }
    #pkInspect .pk-istats { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; } #pkInspect .pk-istats span { background: rgba(255,255,255,.08); border-radius: 6px; padding: 3px 8px; font-size: 13.5px; }
    #pkInspect .pk-itxt { font-size: 14.5px; line-height: 1.5; }
    #pkInspect ul { margin: 10px 0 0; padding-left: 18px; font-size: 13px; opacity: .9; }
    #pkInspect .pk-iflav { font-style: italic; opacity: .7; margin-top: 10px; font-size: 13.5px; }
    #pkInspect .pk-iown { margin-top: 12px; font-size: 13.5px; color: #f6d77a; }
    #pkInspect .rar-label.common { color: #cfc6b0; } #pkInspect .rar-label.renowned { color: #d6dde8; } #pkInspect .rar-label.fabled { color: #f3cf6a; } #pkInspect .rar-label.legendary { color: #ffae52; }
    #pkToast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 99999; background: rgba(20,14,6,.95); border: 1px solid #e9c25e; color: #f6e3b0; padding: 10px 18px; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,.6); font-size: 15px; }
    .pk-vic { display: flex; flex-direction: column; gap: 3px; align-items: center; margin: 10px auto 0; padding: 8px 14px; border: 1px solid rgba(233,194,94,.45); border-radius: 10px; background: rgba(0,0,0,.35); font-size: 14px; max-width: 520px; }
    .pk-vic b { color: #f3cf6a; } .pk-vic button { margin-top: 4px; font: inherit; cursor: pointer; border-radius: 8px; border: 1px solid rgba(233,194,94,.6); background: linear-gradient(#3a2a10, #22180a); color: #f6e3b0; padding: 5px 12px; }
    /* v0.191.1: the stone button skin wiped this badge ("Collection7"); ids make it win. */
    #titleScreen #tsPacksBtn .pk-b:not(#x) { display: inline-block; min-width: 18px; box-sizing: border-box; background: #b3261e !important; color: #fff !important; border-radius: 999px !important; padding: 1px 6px !important; margin-left: 7px !important; font: 700 11.5px/1.3 system-ui, sans-serif !important; text-shadow: none !important; vertical-align: 1px; box-shadow: 0 0 0 1px rgba(0,0,0,.35); }
    `;
    document.head.appendChild(st);
  }

  // ---- cards -------------------------------------------------------------------------------------
  const PACK_ART = "assets/thumbnails/harvest/pack_harvest.webp"; // v0.190.1: painted in Midjourney (Relax), job 25d3e5ce/0_3
  function packHtml(n, off, attrs = "") {
    return `<div class="pk-pack${off ? " off" : ""}" ${attrs} title="${off ? "No packs to open" : "Open a pack"}">
      <div class="pk-strip"></div><div class="pk-rip"></div><div class="pk-spill"></div><div class="pk-art" style="background-image:url('${PACK_ART}')"></div>
      <div class="pk-name"><small>The Corn Game</small>Harvest Pack</div><div class="pk-shine"></div>${n > 0 ? `<span class="pk-count">${n}</span>` : ""}</div>`;
  }
  const kindOf = (c) => [c.faction, c.type].filter(Boolean).join(" ");
  // The full card: its painting fills the card, its name sits over the foot, in its rarity frame (living for
  // Fabled and Legendary; a Legendary's painting loops).
  function fullCard(id, foil) {
    const c = card(id), tier = tierOf(id), LC = window.CornLivingCard;
    const art = `<img class="art" src="${esc(bigArt(c))}" alt="">`;
    const inner = LC ? LC.card({ rarity: tier, art, faction: c.faction, id, name: c.name, kind: kindOf(c) })
      : `<div class="lc-card">${art}<div class="name">${esc(c.name)}</div></div>`;
    return `<div class="pk-cardwrap${foil ? " foil" : ""}" data-pk-inspect="${esc(id)}" data-pk-foil="${foil ? 1 : 0}">${inner}<span class="pk-cost">${esc(c.cost ?? "")}</span>${foil ? '<span class="pk-foiltag">✦ FOIL</span>' : ""}</div>`;
  }
  // A light tile for the collection grid (hundreds of living cards would be heavy): full art, name over it.
  function tileHtml(id, foil) {
    const c = card(id), tier = tierOf(id);
    return `<div class="pk-tile ${tier}" style="background-image:url('${esc(thumb(c))}');--fc:${FAC_COLOR[c.faction] || "#e7c76a"}"><div class="pk-tn"><small>${esc(TIER_NAME[tier])}</small>${esc(c.name || id)}</div></div>`;
  }

  // ---- inspect -----------------------------------------------------------------------------------
  function inspect(id, foil) {
    const c = card(id);
    if (!c.name) return;
    styles();
    $("pkInspect")?.remove();
    const tier = tierOf(id), e = col.cards[id] || [0, 0];
    const kw = (() => { try { return window.CornTileLanguage?.keywordRows?.(c) || ""; } catch { return ""; } })();
    const stats = c.type === "Unit" ? [`⚔ ${c.attack}`, `♥ ${c.health}`, `Move ${c.move ?? 2}`, ...((c.range || 1) > 1 ? [`Range ${c.range}`] : [])] : [];
    const box = document.createElement("div");
    box.id = "pkInspect";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", c.name);
    box.innerHTML = `<div class="pk-ibox">
      <div class="pk-ibig">${fullCard(id, foil).replace(/data-pk-inspect="[^"]*"/, "")}</div>
      <div class="pk-itext">
        <h3>${esc(c.name)}</h3>
        <div class="pk-itype">${esc(c.faction)} ${esc(c.type)} · ${esc(c.cost)} Mana · <span class="rar-label ${tier}">${esc(TIER_NAME[tier])}</span>${foil ? " · ✦ Foil" : ""}</div>
        ${stats.length ? `<div class="pk-istats">${stats.map((s) => `<span>${esc(s)}</span>`).join("")}</div>` : ""}
        <div class="pk-itxt">${esc(c.text || "")}</div>
        ${kw ? `<ul class="hr-pv-kws">${kw}</ul>` : ""}
        ${c.flavour ? `<div class="pk-iflav">“${esc(c.flavour)}”</div>` : ""}
        <div class="pk-iown">${e[0] ? `In your collection: ${e[0]}${e[1] ? ` (${e[1]} foil)` : ""}` : "Not in your collection yet"}</div>
        <p style="margin:14px 0 0"><button type="button" data-pk-x="1">Close</button></p>
      </div></div>`;
    document.body.appendChild(box);
    box.addEventListener("click", (ev) => { if (ev.target === box || ev.target.closest("[data-pk-x]")) box.remove(); });
    addEventListener("keydown", function k(ev) { if (ev.key === "Escape") { box.remove(); removeEventListener("keydown", k); } });
  }

  // ---- the packs screen --------------------------------------------------------------------------
  let tab = "home"; // "home" or a faction (the collection)
  function stats() {
    const P = pool();
    return { owned: P.all.filter((id) => col.cards[id]?.[0] > 0).length, total: P.all.length };
  }
  const pct = (x) => `${Math.round(x * 1000) / 10}%`;
  function ownedIn(f) {
    const ids = pool().all.filter((id) => card(id).faction === f);
    return `${ids.filter((id) => col.cards[id]?.[0] > 0).length}/${ids.length}`;
  }
  function homeHtml() {
    fresh();
    const q = quest(), s = stats();
    const dev = /[?&]packtest=1/.test(location.search);
    return `<div class="pk-main">
      <div>
        <div class="pk-panel" style="text-align:center">
          ${packHtml(col.packs, col.packs <= 0, col.packs > 0 ? 'data-pk-act="open"' : "")}
          <button type="button" data-pk-act="open" ${col.packs > 0 ? "" : "disabled"}>Open a pack</button>
          <button type="button" class="ghost" data-pk-act="buy" ${col.seeds >= PACK_PRICE ? "" : "disabled"}>Buy a pack: ${PACK_PRICE} Seeds</button>
          ${dev ? `<p><button type="button" class="ghost" data-pk-act="dev">+5 test packs</button></p>` : ""}
        </div>
        <div class="pk-panel" style="margin-top:14px">
          <h3>Today</h3>
          <p>Wins against the bot or online: <b>${col.day.wins} of ${WINS_PER_DAY}</b> (${WIN_SEEDS} Seeds each).</p>
          <p>Daily quest: <b>${esc(q.text)}</b> for ${QUEST_SEEDS} Seeds. ${col.day.quest ? "✔ Done" : ""}</p>
          <p>Harvest Run: every boss you beat gives a pack.</p>
        </div>
      </div>
      <div>
        <div class="pk-panel">
          <h3>Your collection</h3>
          <p><b>${s.owned}</b> of ${s.total} cards found · ${col.opened} packs opened</p>
          <div class="pk-bar"><i style="width:${Math.round(100 * s.owned / Math.max(1, s.total))}%"></i></div>
          <div class="pk-tabs">${FACTIONS.map((f) => `<button type="button" data-pk-tab="${f}">${f} ${ownedIn(f)}</button>`).join("")}</div>
          <p class="pk-note">A preview: your collection is saved in this browser only, and every card stays free in deckbuilding for now.</p>
          <p class="pk-test-row"><button type="button" class="ghost" data-pk-act="test" title="Open as many as you like. Test packs use no pack and add nothing to your collection or dust.">🧪 Open a test pack</button> <span class="pk-note">Unlimited; adds nothing to your collection.</span></p>
        </div>
        <div class="pk-panel" style="margin-top:14px">
          <h3>What's in a Harvest Pack</h3>
          <ul>
            <li>3 Common cards.</li>
            <li>1 foiled card: Common, or ${pct(ODDS.foiled.renowned)} Renowned, ${pct(ODDS.foiled.fabled)} Fabled, ${pct(ODDS.foiled.legendary)} Legendary.</li>
            <li>1 Renowned card, or ${pct(ODDS.rare.fabled)} Fabled, ${pct(ODDS.rare.legendary)} Legendary; ${pct(ODDS.rareFoil)} chance it's foiled.</li>
            <li>5 to 15 card dust and up to 10 cosmetic dust.</li>
          </ul>
          <p class="pk-note">Card dust will buy a card of your choice, and cosmetic dust will buy looks, in a later update. You keep every copy of every card.</p>
        </div>
      </div>
    </div>`;
  }
  function collectionHtml(f) {
    const ids = pool().all.filter((id) => card(id).faction === f)
      .sort((a, b) => TIERS.indexOf(tierOf(b)) - TIERS.indexOf(tierOf(a)) || (Number(card(a).cost) || 0) - (Number(card(b).cost) || 0) || String(card(a).name).localeCompare(card(b).name));
    return `<div class="pk-panel">
      <div class="pk-tabs"><button type="button" class="ghost" data-pk-tab="home">← Packs</button><button type="button" class="ghost" data-pk-act="test" title="Unlimited. Test packs use no pack and add nothing to your collection or dust.">🧪 Test pack</button>${FACTIONS.map((x) => `<button type="button" class="${x === f ? "on" : ""}" data-pk-tab="${x}">${x} ${ownedIn(x)}</button>`).join("")}</div>
      <div class="pk-grid">${ids.map((id) => { const e = col.cards[id] || [0, 0];
        return `<div class="pk-cell${e[0] ? "" : " missing"}${e[1] ? " foil" : ""}" data-pk-inspect="${esc(id)}" data-pk-foil="${e[1] ? 1 : 0}" title="${esc(card(id).name)}: click to inspect">${tileHtml(id)}${e[0] ? `<span class="pk-n">×${e[0]}${e[1] ? ` · ✦${e[1]}` : ""}</span>` : ""}</div>`; }).join("")}</div>
    </div>`;
  }
  function render() {
    styles();
    let el = $("packsScreen");
    if (!el) {
      el = document.createElement("div");
      el.id = "packsScreen";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-label", "Packs and collection");
      document.body.appendChild(el);
      el.addEventListener("click", onClick);
    }
    el.hidden = false;
    el.innerHTML = `<div class="pk-wrap">
      <div class="pk-top"><h2 style="margin-right:8px">Packs &amp; Collection</h2>
        <span class="pk-chip">Packs <b>${col.packs}</b></span><span class="pk-chip">🌽 Seeds <b>${col.seeds}</b></span>
        <span class="pk-chip" title="Will buy a card of your choice in a later update">Card dust <b>${col.cardDust}</b></span>
        <span class="pk-chip" title="Will buy cosmetics in a later update">Cosmetic dust <b>${col.cosmeticDust}</b></span>
        <button type="button" class="ghost pk-close" data-pk-act="close">Close</button></div>
      ${tab === "home" ? homeHtml() : collectionHtml(tab)}</div>`;
  }
  let returnToTitle = false;
  function open(opts = {}) {
    returnToTitle = !!opts.fromTitle;
    tab = "home";
    render();
  }
  function close() {
    const el = $("packsScreen");
    if (el) el.hidden = true;
    if (returnToTitle) { returnToTitle = false; const t = $("titleScreen"); if (t) t.hidden = false; }
  }
  function onClick(e) {
    const t = e.target.closest("[data-pk-tab]");
    if (t) { tab = t.dataset.pkTab; render(); $("packsScreen").scrollTop = 0; return; }
    const ins = e.target.closest("[data-pk-inspect]");
    if (ins) { inspect(ins.dataset.pkInspect, ins.dataset.pkFoil === "1"); return; }
    const a = e.target.closest("[data-pk-act]");
    if (!a) return;
    const act = a.dataset.pkAct;
    if (act === "close") close();
    else if (act === "buy") { if (buy()) render(); }
    else if (act === "dev") { col.packs += 5; save(); render(); }
    else if (act === "open") startOpening();
    else if (act === "test") startOpening(null, true);
  }

  // ---- the opening -------------------------------------------------------------------------------
  function sfx(kind, delay) { try { window.CornSoundMotion?.play?.(kind, delay || 0); } catch {} }
  const motion = () => { try { return !matchMedia("(prefers-reduced-motion: reduce)").matches && window.CornSoundMotion?.settings?.motion !== false; } catch { return true; } };
  function sparks(slot, color, n) {
    for (let i = 0; i < n; i++) {
      const s = document.createElement("i");
      s.className = "pk-spark";
      const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 190;
      s.style.cssText = `--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r}px;--d:${(0.7 + Math.random() * 0.8).toFixed(2)}s;--rc:${color}`;
      slot.appendChild(s);
      setTimeout(() => s.remove(), 1700);
    }
  }
  function startOpening(forced, test) {
    const p = openPack(forced, test);
    if (!p) return;
    styles();
    $("pkOpen")?.remove();
    const ov = document.createElement("div");
    ov.id = "pkOpen";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-label", "Opening a pack");
    ov.innerHTML = `<div class="pk-stage">
      <div class="pk-hint">Drag across the top of the pack to tear it open</div>
      <div class="pk-holder">${packHtml(0, false, 'data-pk-tear="1" tabindex="0"').replace('<div class="pk-shine">', '<i class="pk-grab"></i><div class="pk-shine">')}</div>
      <div class="pk-row" hidden>${p.cards.map((c, i) => {
        const tier = tierOf(c.id), fc = FAC_COLOR[card(c.id).faction] || "#ffae52";
        return `<div class="pk-slot glow-${tier}" style="--fc:${fc}" data-pk-i="${i}">
        <div class="pk-rays" style="--rc:${tier === "legendary" ? fc : "rgba(255,220,120,.8)"}"></div>
        <div class="pk-flip"><div class="pk-back">🌽</div><div class="pk-face">${fullCard(c.id, c.foil)}</div></div>
        <div class="pk-tag">${c.isNew ? '<b class="new">NEW</b>' : ""}<span class="t-${tier}">${TIER_NAME[tier]}</span>${c.foil ? " · ✦ Foil" : ""}</div></div>`; }).join("")}</div>
      <div class="pk-btns" hidden><button type="button" data-pk-all="1">Turn them all over</button></div>
    </div>`;
    document.body.appendChild(ov);
    const row = ov.querySelector(".pk-row"), btns = ov.querySelector(".pk-btns"), hint = ov.querySelector(".pk-hint");
    const pk = ov.querySelector(".pk-pack"), rip = ov.querySelector(".pk-rip");
    let torn = false, flipped = 0;

    // Tearing: drag along the top strip (or anywhere across the pack) left to right; the rip glows as it
    // goes and the strip tilts up. A plain click or Enter tears it too, after a nudge, so no one is stuck.
    let drag = null, taps = 0;
    const tearTo = (f) => {
      f = Math.max(0, Math.min(1, f));
      rip.style.width = `${f * 100}%`;
      pk.querySelector(".pk-strip").style.transform = `rotate(${-f * 9}deg) translateY(${-f * 6}px)`;
      if (f >= 0.72) tear();
    };
    const tear = () => {
      if (torn) return;
      torn = true;
      drag = null;
      pk.querySelector(".pk-strip").style.transform = "";
      rip.style.width = "100%";
      hint.textContent = "";
      sfx("rustle"); sfx("whoosh", 0.12);
      const go = () => {
        ov.querySelector(".pk-holder").remove();
        row.hidden = false; btns.hidden = false;
        hint.textContent = "Click a card to turn it over";
        [...row.children].forEach((s, i) => setTimeout(() => { s.classList.add("in"); sfx("draw"); }, motion() ? 110 * i : 0));
      };
      if (!motion()) { go(); return; }
      pk.classList.add("torn");
      setTimeout(() => pk.classList.add("gone"), 700);
      setTimeout(go, 1100);
    };
    pk.addEventListener("pointerdown", (e) => {
      if (torn) return;
      const r = pk.getBoundingClientRect();
      drag = { x0: e.clientX, left: r.left, w: r.width, moved: false };
      pk.classList.add("drag");
      try { pk.setPointerCapture(e.pointerId); } catch {}
    });
    pk.addEventListener("pointermove", (e) => {
      if (!drag || torn) return;
      const f = (e.clientX - Math.min(drag.x0, drag.left + drag.w * 0.15)) / (drag.w * 0.85);
      if (Math.abs(e.clientX - drag.x0) > 6) drag.moved = true;
      if (drag.moved) tearTo(f);
    });
    const up = () => {
      if (!drag || torn) return;
      const moved = drag.moved;
      drag = null;
      pk.classList.remove("drag");
      if (!moved) { taps++; if (taps >= 2) { tear(); return; } hint.textContent = "Drag across the top to tear it (or click again)"; }
      rip.style.width = "0"; pk.querySelector(".pk-strip").style.transform = "";
    };
    pk.addEventListener("pointerup", up);
    pk.addEventListener("pointercancel", up);
    pk.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tear(); } });

    const finish = () => {
      hint.innerHTML = p.test ? `<span class="pk-dust">Test pack: nothing was added to your collection · click a card to inspect it</span>`
        : `<span class="pk-dust">+${p.dust.card} card dust · +${p.dust.cosmetic} cosmetic dust · click a card to inspect it</span>`;
      btns.innerHTML = p.test ? `<button type="button" data-pk-again="test">Open another test pack</button><button type="button" data-pk-done="1">Done</button>`
        : `${col.packs > 0 ? `<button type="button" data-pk-again="1">Open another (${col.packs} left)</button>` : ""}<button type="button" data-pk-done="1">Done</button>`;
    };
    const flip = (slot) => {
      if (!slot || slot.classList.contains("up")) return false;
      const c = p.cards[Number(slot.dataset.pkI)], tier = tierOf(c.id), fc = FAC_COLOR[card(c.id).faction] || "#ffae52";
      const big = tier === "legendary" || tier === "fabled";
      slot.classList.add("up");
      if (big) slot.classList.add("big");
      flipped++;
      const face = slot.querySelector(".pk-cardwrap");
      const reveal = () => {
        if (!motion()) return;
        if (c.foil) { face.classList.add("foil-reveal"); sparks(slot, "#f6f0ff", 14); sfx("clink"); setTimeout(() => face.classList.remove("foil-reveal"), 1200); }
        if (tier === "fabled") {
          slot.classList.add("fx-fabled"); sparks(slot, "#ffd76a", 22); sfx("mana");
        } else if (tier === "legendary") {
          slot.classList.add("fx-legendary"); sparks(slot, fc, 40);
          ov.classList.add("shake"); setTimeout(() => ov.classList.remove("shake"), 600);
          const fl = document.createElement("div");
          fl.className = "pk-flash";
          const r = slot.getBoundingClientRect();
          fl.style.background = `radial-gradient(circle at ${r.left + r.width / 2}px ${r.top + r.height / 2}px, ${fc}, rgba(255,240,200,.35) 30%, transparent 62%)`;
          ov.appendChild(fl); setTimeout(() => fl.remove(), 1200);
          const bn = document.createElement("div");
          bn.className = "pk-banner"; bn.style.setProperty("--rc", fc); bn.textContent = "Legendary!";
          ov.appendChild(bn); setTimeout(() => bn.remove(), 2300);
          sfx("hr_ach"); sfx("leaderHit", 0.05);
        } else if (tier === "renowned") sfx("clink");
        else sfx("draw");
      };
      setTimeout(reveal, big ? 420 : 250);
      if (flipped === p.cards.length) setTimeout(finish, big ? 900 : 400);
      return true;
    };
    ov.addEventListener("click", (e) => {
      const slot = e.target.closest(".pk-slot");
      if (slot) {
        if (slot.classList.contains("up")) { const w = slot.querySelector("[data-pk-inspect]"); if (w) inspect(w.dataset.pkInspect, w.dataset.pkFoil === "1"); }
        else flip(slot);
        return;
      }
      if (e.target.closest("[data-pk-all]")) {
        let k = 0;
        [...row.children].forEach((s) => { if (!s.classList.contains("up")) { const d = k++ * (motion() ? 380 : 0); setTimeout(() => flip(s), d); } });
        return;
      }
      if (e.target.closest("[data-pk-again]")) { const again = e.target.closest("[data-pk-again]").dataset.pkAgain === "test"; ov.remove(); startOpening(null, again); return; }
      if (e.target.closest("[data-pk-done]")) { ov.remove(); if ($("packsScreen") && !$("packsScreen").hidden) render(); }
    });
    pk.focus?.();
  }

  // ---- entry points ------------------------------------------------------------------------------
  function toast(text) {
    styles();
    $("pkToast")?.remove();
    const t = document.createElement("div");
    t.id = "pkToast"; t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  }
  function badge() {
    const b = $("tsPacksBtn");
    // v0.191.1: the badge's style lived with the Packs screen's styles, which load only when that
    // screen opens, so the title showed "Collection7". It gets its own small style now.
    if (b && !$("pkBadgeStyle")) {
      const st = document.createElement("style"); st.id = "pkBadgeStyle";
      st.textContent = `#titleScreen #tsPacksBtn .pk-b:not(#x) { display: inline-block; min-width: 18px; box-sizing: border-box; background: #b3261e !important; color: #fff !important; border-radius: 999px !important; padding: 1px 6px !important; margin-left: 7px !important; font: 700 11.5px/1.3 system-ui, sans-serif !important; text-shadow: none !important; vertical-align: 1px; box-shadow: 0 0 0 1px rgba(0,0,0,.35); }`;
      document.head.appendChild(st);
    }
    if (b) b.innerHTML = `Packs &amp; Collection${col.packs > 0 ? `<span class="pk-b">${col.packs}</span>` : ""}`;
  }
  function installTitleButton() {
    const foot = document.querySelector("#titleScreen .ts-foot");
    if (!foot || $("tsPacksBtn")) return;
    const b = document.createElement("button");
    b.type = "button"; b.id = "tsPacksBtn";
    foot.insertBefore(b, foot.firstChild);
    badge();
    b.addEventListener("click", (e) => { e.stopPropagation(); const t = $("titleScreen"); if (t) t.hidden = true; open({ fromTitle: true }); });
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-pk-open]");
    if (b) { document.getElementById("vicScreen")?.remove(); open(); }
  });
  function boot() { installTitleButton(); hookVictory(); }
  boot();
  addEventListener("DOMContentLoaded", boot);
  addEventListener("load", boot);
  setTimeout(boot, 1500);

  window.CornPacks = { version: VERSION, open, close, earn, rewardWin, rollPack, openPack, inspect, odds: ODDS, pool: () => pool(), get collection() { return col; },
    grant(n = 1) { col.packs += n; save(); }, reset() { col = blank(); save(); }, startOpening };
})();
