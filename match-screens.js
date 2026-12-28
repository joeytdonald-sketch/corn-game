// v0.163 — The start and end of a match.
//
// - "Leader vs Leader" splash when a match starts: each Leader's portrait, name and line.
//   Click or wait 2.8 s. Not for bot simulations, Harvest Run fights or pages in a frame.
// - (The end of a match is victory.js: v0.163 added Rematch, Main menu and Defeat vs the bot.)
// - Leader names instead of seat codes in the winner banner and messages.
// - How to play: once before your first match, and from the title screen or Match Setup.
// - End Turn asks first when Mana would be wasted on playable cards or a Unit can still attack.
(function () {
  "use strict";
  if (!window.LEADER_DB || typeof startConfiguredMatch !== "function") return;

  const FACTION_COLOUR = { Humanum: "#d8c27a", Nereids: "#69d4e8", Elphin: "#8ee08f", Daemons: "#d96855", Sylphs: "#b9a8ff", Duneborn: "#e8b85c", Dwarves: "#d8925c" };
  // Leaders without a flavour line get one here.
  const START = {
    humanum_darius: "Shields up. We march as one.",
    nereid_leader: "The water always returns."
  };

  const off = () => {
    if (window.top !== window) return true;
    const sim = window.CornSim?.state;
    if ((typeof sim === "function" ? sim() : sim)?.running) return true;
    try { if (window.CornHarvestRun?.fightCfg?.()) return true; } catch {}
    return false;
  };
  const leaderOf = (seat) => {
    const id = state?.players?.[seat]?.leaderId;
    return (id && LEADER_DB[id]) || null;
  };
  const seatName = (seat) => leaderOf(seat)?.name || seat;
  const portrait = (leader) => {
    if (!leader) return "";
    try { const p = window.CornArtLookup?.painting(leader.id, leader); if (p) return p; } catch {}
    return `assets/art/leaders/${leader.id}.webp`;
  };
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const seats = () => Object.keys(state?.players || {});
  // The seat played at this screen: online, the assigned seat; against the bot, the human.
  function mySeat() {
    const online = window.CornOnline?.session;
    if (online?.active && online.assignedPlayer) return online.assignedPlayer;
    const botSeats = String(state?.matchSetup?.botControls || "").split(/[,\s]+/).filter(Boolean);
    if (botSeats.length) return seats().find((s) => !botSeats.includes(s)) || null;
    return null; // hotseat: nobody in particular
  }

  // ---- names instead of seat codes -------------------------------------------------------
  if (typeof setMessage === "function") {
    const prev = setMessage;
    setMessage = function (msg) {
      if (typeof msg === "string" && state?.players) {
        msg = msg.replace(/^GAME WON — (P\d) wins!$/, (_, s) => `GAME WON — ${seatName(s)} wins!`)
          .replace(/^(P\d) concedes — (P\d) wins!$/, (_, a, b) => `${seatName(a)} concedes — ${seatName(b)} wins!`);
      }
      return prev.apply(this, [msg, ...[].slice.call(arguments, 1)]);
    };
  }

  // ---- styles ----------------------------------------------------------------------------
  const style = document.createElement("style");
  style.textContent = `
    #msVs { position: fixed; inset: 0; z-index: 9700; color: #f3e7c9; font: 15px/1.4 system-ui, sans-serif; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; background: #0b0805; cursor: pointer; animation: msFadeOut .5s ease-in 2.4s forwards; }
    #msVs .ms-side { height: 100%; position: relative; overflow: hidden; }
    #msVs .ms-side img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 20%; opacity: .9; }
    #msVs .ms-side.l img { animation: msInL .6s ease-out both; -webkit-mask-image: linear-gradient(90deg, #000 55%, transparent); mask-image: linear-gradient(90deg, #000 55%, transparent); }
    #msVs .ms-side.r img { animation: msInR .6s ease-out both; -webkit-mask-image: linear-gradient(270deg, #000 55%, transparent); mask-image: linear-gradient(270deg, #000 55%, transparent); }
    #msVs .ms-name { position: absolute; bottom: 9%; left: 0; right: 0; padding: 0 6%; text-shadow: 0 2px 12px #000; animation: msRise .6s .25s ease-out both; }
    #msVs .ms-side.r .ms-name { text-align: right; }
    #msVs .ms-name b { display: block; font: 700 clamp(22px, 3.2vw, 40px)/1.1 Georgia, serif; color: var(--c); }
    #msVs .ms-name i { display: block; font: italic clamp(14px, 1.4vw, 18px) Georgia, serif; opacity: .9; margin-top: 6px; }
    #msVs .ms-name small { display: block; letter-spacing: .14em; text-transform: uppercase; font-size: 12px; opacity: .75; margin-top: 4px; }
    #msVs .ms-vs { font: 700 clamp(48px, 7vw, 96px) Georgia, serif; color: #f6d77a; text-shadow: 0 0 30px rgba(246,215,122,.5), 0 4px 18px #000; padding: 0 2vw; animation: msPop .5s .2s ease-out both; }
    #msVs .ms-many { grid-column: 1 / -1; display: flex; justify-content: center; gap: 2vw; flex-wrap: wrap; padding: 4vh 2vw; }
    #msVs .ms-many figure { margin: 0; width: min(15vw, 190px); text-align: center; animation: msRise .5s ease-out both; }
    #msVs .ms-many img { width: 100%; aspect-ratio: 2/3; object-fit: cover; border-radius: 10px; border: 2px solid var(--c); }
    #msVs .ms-many figcaption { font: 700 15px Georgia, serif; color: var(--c); margin-top: 6px; }
    @keyframes msInL { from { transform: translateX(-12%); opacity: 0; } }
    @keyframes msInR { from { transform: translateX(12%); opacity: 0; } }
    @keyframes msRise { from { transform: translateY(16px); opacity: 0; } }
    @keyframes msPop { from { transform: scale(.4); opacity: 0; } }
    @keyframes msFadeOut { to { opacity: 0; visibility: hidden; } }
    @media (max-width: 700px) { #msVs .ms-vs { padding: 0; } }
    /* Tall screens (phones): one Leader above the other. */
    @media (max-aspect-ratio: 1/1) {
      #msVs { grid-template-columns: 1fr; grid-template-rows: 1fr auto 1fr; }
      #msVs .ms-side.l img { -webkit-mask-image: linear-gradient(180deg, #000 60%, transparent); mask-image: linear-gradient(180deg, #000 60%, transparent); }
      #msVs .ms-side.r img { -webkit-mask-image: linear-gradient(0deg, #000 60%, transparent); mask-image: linear-gradient(0deg, #000 60%, transparent); object-position: center 15%; }
      #msVs .ms-side.r .ms-name { text-align: left; bottom: auto; top: 8%; }
      #msVs .ms-name { bottom: 6%; }
      #msVs .ms-name b { font-size: clamp(22px, 6.5vw, 34px); }
      #msVs .ms-vs { text-align: center; font-size: clamp(40px, 11vw, 64px); }
      #msVs .ms-many figure { width: min(28vw, 150px); }
    }
  `;
  document.head.appendChild(style);

  // ---- Leader vs Leader ------------------------------------------------------------------
  function showVs() {
    document.getElementById("msVs")?.remove();
    const list = seats().map(leaderOf).filter(Boolean);
    if (list.length < 2) return;
    const el = document.createElement("div");
    el.id = "msVs";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Match start");
    const line = (l) => l.flavour || START[l.id] || "";
    const side = (l, cls) => `<div class="ms-side ${cls}" style="--c:${FACTION_COLOUR[l.faction] || "#f6d77a"}"><img src="${esc(portrait(l))}" alt="">
      <div class="ms-name"><small>${esc(l.faction)}</small><b>${esc(l.name)}</b><i>${esc(line(l))}</i></div></div>`;
    if (list.length === 2) el.innerHTML = side(list[0], "l") + `<div class="ms-vs">VS</div>` + side(list[1], "r");
    else el.innerHTML = `<div class="ms-many">${list.map((l) => `<figure style="--c:${FACTION_COLOUR[l.faction] || "#f6d77a"}"><img src="${esc(portrait(l))}" alt=""><figcaption>${esc(l.name)}</figcaption></figure>`).join("")}</div>`;
    const done = () => el.remove();
    el.addEventListener("click", done);
    el.addEventListener("animationend", (e) => { if (e.animationName === "msFadeOut") done(); });
    document.body.appendChild(el);
  }
  const prevStart = startConfiguredMatch;
  startConfiguredMatch = function () {
    const result = prevStart.apply(this, arguments);
    if (!off()) setTimeout(() => {
      if (off() || !state || state.winner) return;
      showVs();
      if (localStorage.getItem(HOWTO_KEY) !== "1") setTimeout(() => { if (!off()) showHowTo(); }, 2900);
    }, 0);
    return result;
  };

  // ---- End Turn guard ---------------------------------------------------------------------
  // Real games: players often ended turns with 4–9 Mana unspent. Before ending, say what is
  // left: cards you can play with Mana that won't carry over, and Units that can still attack.
  const WARN_KEY = "cornEndTurnWarn";
  function leftover() {
    const seat = state?.activePlayer;
    const p = state?.players?.[seat];
    if (!p) return null;
    let lost = p.manaCurrent || 0;
    try { const f = typeof mpForecast === "function" ? mpForecast(seat) : null; if (f) lost = f.lost; } catch {}
    let cards = 0;
    if (lost > 0) {
      for (const id of new Set(p.hand || [])) {
        const c = CARD_DB[id];
        if (!c || ((c.cost || 0) > (p.manaCurrent || 0) && !window.CornMoult?.fits(c, seat))) continue;
        if (c.type === "Unit") { try { if (!legalSpawns(id, seat).length) continue; } catch { continue; } }
        cards += (p.hand || []).filter((x) => x === id).length;
      }
    }
    let attackers = 0;
    for (const u of state.units || []) {
      if (!u.alive || u.owner !== seat || (u.attacksMade || 0) >= 1 || (u.remainingAP || 0) < 1) continue;
      try { if (typeof canActWith === "function" && canActWith(u)) continue; if (legalAttacks(u).length) attackers += 1; } catch {}
    }
    return { lost: cards ? lost : 0, cards, attackers, glass: window.CornSunGlass?.waiting()?.name || "" };
  }
  function humanTurn() {
    if (!state || state.winner || off()) return false;
    try { if (typeof v058IsBotTurn === "function" && v058IsBotTurn()) return false; } catch {}
    const online = window.CornOnline?.session;
    if (online?.active && online.assignedPlayer && online.assignedPlayer !== state.activePlayer) return false;
    return true;
  }
  function guard(e) {
    if (localStorage.getItem(WARN_KEY) === "off" || !humanTurn() || document.getElementById("msWarn")) return;
    const left = leftover();
    if (!left || (!left.cards && !left.attackers && !left.glass)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    const bits = [];
    if (left.cards) bits.push(`${left.lost} Mana that won't carry over, and ${left.cards} card${left.cards === 1 ? "" : "s"} you can play`);
    if (left.attackers) bits.push(`${left.attackers} Unit${left.attackers === 1 ? "" : "s"} that can still attack`);
    if (left.glass) bits.push(`${left.glass}'s Sun-Glass to use`);
    const box = document.createElement("div");
    box.id = "msWarn";
    box.setAttribute("role", "alertdialog");
    box.innerHTML = `<p>You still have ${bits.join(", and ")}.</p>
      <div><button type="button" data-w="keep" class="go">Keep playing</button><button type="button" data-w="end">End turn</button></div>
      <label><input type="checkbox" data-w="never"> Don't warn me again</label>`;
    box.addEventListener("click", (ev) => {
      const w = ev.target.closest("[data-w]")?.dataset.w;
      if (w === "never") { localStorage.setItem(WARN_KEY, ev.target.checked ? "off" : "on"); return; }
      if (!w) return;
      box.remove();
      if (w === "end") { try { endTurn(); } catch (err) { console.error(err); } }
    });
    document.body.appendChild(box);
    box.querySelector("[data-w=keep]").focus();
  }
  document.getElementById("endTurnBtn")?.addEventListener("click", guard, true);
  style.textContent += `
    #msWarn { position: fixed; right: 24px; bottom: 120px; z-index: 9650; max-width: 330px; padding: 14px 16px; border-radius: 12px; color: #f3e7c9;
      background: rgba(18,12,5,.96); border: 1px solid #c99a3a; box-shadow: 0 10px 30px rgba(0,0,0,.6); font: 14px/1.4 system-ui, sans-serif; animation: msRise .25s ease-out both; }
    #msWarn p { margin: 0 0 10px; }
    #msWarn div { display: flex; gap: 8px; margin-bottom: 8px; }
    #msWarn button { all: unset; cursor: pointer; padding: 7px 13px; border-radius: 7px; font-weight: 700; border: 1px solid #8a6d33; background: rgba(16,11,5,.8) !important; color: #f3e7c9 !important; }
    #msWarn button.go { background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; border-color: transparent; }
    #msWarn label { font-size: 12.5px; opacity: .8; display: flex; gap: 6px; align-items: center; }
  `;

  // ---- How to play ------------------------------------------------------------------------
  // Replaces the old "Quick start for this build" popup. Shown once before your first match,
  // and any time from the title screen or Match Setup.
  const HOWTO_KEY = "cornHowToSeen";
  const HOWTO = [
    "<b>Win</b> by bringing the enemy Leader to 0 Health. Lose yours and the match is over.",
    "<b>Mana</b> refills each turn. Your maximum grows by 1 a turn up to 8, and unspent Mana carries over only up to that maximum, so spend it.",
    "<b>Play cards</b> from the hand below the board. Units enter on an empty tile in your Player Zone (highlighted); Spells show their targets when selected.",
    "<b>Units</b> spend AP to move a hex at a time and 1 AP to attack, once a turn. A defender in range hits back, so check the Combat Forecast first.",
    "<b>Terrain matters:</b> Forest, Water, Mountains and Flood change movement and combat. Hover any tile or unit to read exactly what it does.",
    "<b>Mana Wells</b> on each flank give +1 Mana every turn you start with a Unit on them; a Leader in the <b>Heartland</b> (the middle) gives +1 too.",
    "<b>Shields</b> block from the front, so facing matters. Click a card or unit for its full text and keywords in the Card Preview.",
    "Press <b>End Turn</b> when you're done. You'll get a reminder if you still have Mana for a card or a Unit that can attack."
  ];
  function showHowTo(then) {
    document.getElementById("msHowTo")?.remove();
    const el = document.createElement("div");
    el.id = "msHowTo";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "How to play");
    el.innerHTML = `<div class="ms-ht"><h2>How to play</h2><ol>${HOWTO.map((t) => `<li>${t}</li>`).join("")}</ol>
      <button type="button" data-ht="ok">Got it</button></div>`;
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target.closest("[data-ht=ok]")) {
        localStorage.setItem(HOWTO_KEY, "1");
        el.remove();
        if (typeof then === "function") then();
      }
    });
    document.body.appendChild(el);
  }
  document.getElementById("firstPlayOverlay")?.remove();
  style.textContent += `
    #msHowTo { position: fixed; inset: 0; z-index: 9850; display: grid; place-items: center; padding: 16px; background: rgba(8,6,3,.78); backdrop-filter: blur(3px); animation: msRise .3s ease-out both; }
    #msHowTo .ms-ht { max-width: 640px; max-height: 92vh; overflow: auto; padding: 22px 26px; border-radius: 14px; color: #f3e7c9; font: 15px/1.5 system-ui, sans-serif;
      background: linear-gradient(rgba(20,14,6,.96), rgba(12,9,5,.97)); border: 1px solid #c99a3a; box-shadow: 0 14px 50px rgba(0,0,0,.7); }
    #msHowTo h2 { margin: 0 0 10px; font: 700 30px Georgia, serif; color: #f6d77a; }
    #msHowTo ol { margin: 0 0 16px; padding-left: 22px; }
    #msHowTo li { margin-bottom: 7px; }
    #msHowTo li b { color: #f6d77a; }
    #msHowTo button { all: unset; cursor: pointer; padding: 9px 20px; border-radius: 8px; font-weight: 700; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
  `;

  // ---- v0.166 first-match hints ------------------------------------------------------------
  // Each shows once per device, the first time its situation comes up on your turn. One at a time,
  // at most one a turn. "Hide all tips" turns them off (Settings can turn them back on).
  const HINT_KEY = "cornHintsSeenV166";
  const seen = () => { try { return JSON.parse(localStorage.getItem(HINT_KEY) || "{}"); } catch { return {}; } };
  const markSeen = (id) => { const s = seen(); s[id] = 1; localStorage.setItem(HINT_KEY, JSON.stringify(s)); };
  const kw = (u, k) => { try { return typeof hasKeyword === "function" ? hasKeyword(u, k) : !!u.keywords?.[k]; } catch { return false; } };
  const near = (a, b, n) => { try { return distance(a, b) <= n; } catch { return false; } };
  const HINTS = [
    { id: "wells", test: (me, mine) => typeof v061ManaWells === "function" && v061ManaWells().some((w) => mine.some((u) => near(u.pos, w.pos, 3))),
      text: "<b>Mana Well nearby.</b> Start your turn with a Unit standing on a Well (the glowing flank tiles) for +1 Mana every turn." },
    { id: "shield", test: (me, mine, foes) => foes.some((u) => kw(u, "Shield")) || mine.some((u) => kw(u, "Shield")),
      text: "<b>Shield faces a way.</b> Attacks from the 3 hexes in front deal 2 less; from the side or behind it doesn't help. Go around it." },
    { id: "taunt", test: (me, mine, foes) => foes.some((u) => kw(u, "Taunt")),
      text: "<b>Taunt.</b> While your Units are in range of an enemy Taunt Unit, that's the only thing they can attack. Kill it or stay out of its range." },
    { id: "flood", test: () => Object.values(state.terrain || {}).includes(Terrain.FLOOD),
      text: "<b>Flood</b> counts as Water for abilities but costs no extra AP to cross. Fire boils it away; Absorb uses it up." },
    { id: "cloak", test: (me, mine, foes) => foes.some((u) => u.statuses?.Cloak),
      text: "<b>Cloaked</b> Units can't be picked by your Spells or abilities until the Cloak wears off. You can still attack them." },
    { id: "stun", test: (me, mine) => mine.some((u) => u.statuses?.Stun),
      text: "<b>Stunned.</b> One of your Units can't move, attack or act this turn. It recovers on its own." },
    { id: "heartland", test: (me, mine) => mine.some((u) => u.type === "Leader" && window.CornLeaderPresence?.inHeartland?.(u.pos)),
      text: "<b>The Heartland</b> is the middle of the board. Start your turn with your Leader there for +1 Mana, but it's exposed." },
    { id: "glossary", test: () => (state.turnNumber || 0) >= 3,
      text: "Not sure what a keyword means? Press <b>?</b> (or open Settings) for the searchable glossary." }
  ];
  let hintTurn = "";
  function hintTick() {
    if (typeof state === "undefined" || !state?.units || state.winner || state.matchSetup?.puzzle || localStorage.getItem("cornHintsOff") === "1") return;
    if (window.CornSim?.running || window.top !== window || document.getElementById("msVs") || document.getElementById("msHowTo") || document.getElementById("msHint")) return;
    const call = document.getElementById("lbTurnCall");
    if (call && getComputedStyle(call).display !== "none" && getComputedStyle(call).visibility !== "hidden" && +getComputedStyle(call).opacity > 0.05) return;
    if (document.getElementById("setupScreen") && !document.getElementById("setupScreen").classList.contains("hidden")) return;
    const me = mySeat() || state.activePlayer;
    if (state.activePlayer !== me) return;
    const turn = `${state.matchSetup?.createdAt || ""}|${state.turnNumber}|${me}`;
    if (hintTurn === turn) return;
    const done = seen();
    const mine = state.units.filter((u) => u.alive && u.owner === me);
    const foes = state.units.filter((u) => u.alive && isFoe(u.owner, me));
    const hint = HINTS.find((h) => { if (done[h.id]) return false; try { return h.test(me, mine, foes); } catch { return false; } });
    if (!hint) return;
    hintTurn = turn;
    markSeen(hint.id);
    const el = document.createElement("div");
    el.id = "msHint";
    el.setAttribute("role", "status");
    el.innerHTML = `<span class="ms-hint-tag">Tip</span><p>${hint.text}</p><div><button type="button" data-hint="ok">Got it</button><button type="button" class="ghost" data-hint="off">Hide all tips</button></div>`;
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-hint]");
      if (!b) return;
      if (b.dataset.hint === "off") localStorage.setItem("cornHintsOff", "1");
      el.remove();
    });
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 20000);
  }
  setInterval(hintTick, 1200);
  const hintStyle = document.createElement("style");
  hintStyle.textContent = `
    #msHint { position: fixed; left: 50%; bottom: 150px; transform: translateX(-50%); z-index: 115; width: min(440px, calc(100vw - 24px)); box-sizing: border-box;
      padding: 12px 14px; border-radius: 12px; color: #f3e7c9 !important; font: 14px/1.45 system-ui, sans-serif; background: rgb(22,16,8) !important; border: 1px solid #c99a3a;
      box-shadow: 0 10px 34px rgba(0,0,0,.6); animation: msHintIn .35s ease-out; }
    @keyframes msHintIn { from { opacity: 0; transform: translate(-50%, 12px); } }
    #msHint .ms-hint-tag { font: 700 11px system-ui; letter-spacing: .08em; text-transform: uppercase; color: #1b1308; background: #f6d77a; padding: 2px 8px; border-radius: 8px; }
    #msHint p { margin: 8px 0 10px; color: #f3e7c9 !important; font: 14px/1.45 system-ui, sans-serif !important; } #msHint b { color: #f6d77a; }
    #msHint div { display: flex; gap: 8px; }
    #msHint button { all: unset; cursor: pointer; padding: 6px 14px; border-radius: 8px; font-weight: 700; font-size: 13px; background: linear-gradient(#f3d27a, #c99a3a) !important; color: #1b1308 !important; }
    #msHint button.ghost { background: none !important; color: #cdbb90 !important; border: 1px solid #8a6d33; }
  `;
  document.head.appendChild(hintStyle);

  // ---- v0.166 phone pass (narrow portrait screens) --------------------------------------------
  // The unit-info side panels and the win helper sat on top of the hexes. On a phone they're
  // hidden (the Card Preview below the board shows the same unit), the Combat Forecast becomes a
  // slim strip along the bottom of the board, and Card Ability / End Turn move to its bottom-right
  // corner, which the hexagon-shaped board leaves empty.
  const phoneStyle = document.createElement("style");
  phoneStyle.textContent = `
    @media (max-width: 620px) {
      #cg77Board #cg80FriendlyInfo, #cg77Board #cg80EnemyInfo, #cg77Board #winHelperV072, #cg77Board #cg80ThreatInfo { display: none !important; }
      #cg77Board #cg80CombatInfo { top: auto !important; bottom: 4px !important; left: 6px !important; right: auto !important; width: calc(58% - 6px) !important;
        max-height: 64px !important; overflow: hidden !important; padding: 4px 8px !important; font-size: 10.5px !important; line-height: 1.3 !important; opacity: .94; }
      #cg77Board #cg80CombatInfo :is(h3, h4, .cg80-panel-title, summary) { display: none !important; }
      #cg77Board #boardActionDockV084 { top: auto !important; bottom: 4px !important; right: 6px !important; left: auto !important; width: 38% !important; min-width: 0 !important; gap: 4px !important; }
      #cg77Board #boardActionDockV084 button { min-height: 34px !important; padding: 4px 6px !important; font-size: 12px !important; }
      #cgRotatePrompt p { font-size: 15px; }
    }
    /* Upright board on a portrait phone: the frame takes the board's full height (viewBox 780 x 985). */
    @media (max-width: 620px) and (orientation: portrait) {
      body.board-vertical-v053 #cg77Board { height: calc(100vw * 985 / 780 + 56px) !important; min-height: calc(100vw * 985 / 780 + 56px) !important; max-height: none !important; }
      html body.board-vertical-v053 #cg77Board #cg80BoardCore #boardSvg#boardSvg { height: calc(100vw * 985 / 780) !important; min-height: 0 !important; max-height: none !important; top: 0 !important; }
      /* Forecast and the action buttons get their own strip under the board. */
      body.board-vertical-v053 #cg77Board #cg80CombatInfo { max-height: 48px !important; bottom: 4px !important; width: calc(50% - 8px) !important; }
      body.board-vertical-v053 #cg77Board #boardActionDockV084 { grid-auto-flow: column !important; grid-template-columns: 1fr 1.2fr !important; bottom: 6px !important; width: calc(50% - 8px) !important; }
      body.board-vertical-v053 #cg77Board #boardActionDockV084 button { white-space: nowrap !important; border-radius: 10px !important; width: auto !important; height: auto !important;
        font-size: 11px !important; letter-spacing: 0 !important; padding: 4px 4px !important; min-width: 0 !important; overflow: hidden; text-overflow: ellipsis; }
      /* The turn header already says whose turn it is. */
      #turnBanner.turn-banner { display: none !important; }
      body.board-vertical-v053 #cg77Board #boardActionDockV084 button { min-height: 40px !important; }
    }
  `;
  document.head.appendChild(phoneStyle);
  // On a portrait phone the board turns upright (Vertical view) so it fills the screen's height;
  // turned sideways it goes back. A view the player picks themselves is kept.
  let autoVertical = false, playerPicked = false;
  document.addEventListener("click", (e) => { if (e.target.closest?.("[data-board-orientation]")) playerPicked = true; }, true);
  const portraitPhone = matchMedia("(max-width: 620px) and (orientation: portrait)");
  function fitOrientation() {
    if (playerPicked || typeof v053SetBoardOrientation !== "function" || typeof v053BoardOrientation === "undefined") return;
    const quiet = (fn) => { const prev = window.setMessage; try { if (typeof setMessage === "function") window.setMessage = () => {}; fn(); } finally { if (prev) window.setMessage = prev; } };
    if (portraitPhone.matches && v053BoardOrientation === "sideways") { autoVertical = true; quiet(() => v053SetBoardOrientation("vertical")); }
    else if (!portraitPhone.matches && autoVertical && v053BoardOrientation === "vertical") { autoVertical = false; quiet(() => v053SetBoardOrientation("sideways")); }
  }
  portraitPhone.addEventListener?.("change", fitOrientation);
  setInterval(fitOrientation, 1500);

  window.CornMatchScreens = { showVs, showHowTo, seatName, mySeat, leftover, HINTS, resetHints: () => { localStorage.removeItem(HINT_KEY); localStorage.removeItem("cornHintsOff"); } };
})();
