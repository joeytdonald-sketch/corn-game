// v0.150.0 — A victory worth winning.
//
// When a match ends, the winning Leader rises in the middle of the screen in
// a burst of light in their faction's colour, with confetti and a fanfare, and
// trash-talks the players they beat, by name. A few lines of the match's
// numbers sit underneath. "Back to the board" closes it; ⤓ Log saves the match.
// v0.163: Leader names instead of seat codes, Defeat when you lose to the bot,
// and Rematch and Main menu buttons.
(function () {
  "use strict";

  const SEAT_NAMES = { P1: "Player 1", P2: "Player 2", P3: "Player 3", P4: "Player 4", P5: "Player 5", P6: "Player 6" };
  const FACTION_COLORS = { Humanum: "#ffd76a", Nereids: "#4fc3ff", Daemons: "#ff5a1a", Sylphs: "#b9a2ff", Elphin: "#86e36b", Duneborn: "#e8b85c", Dwarves: "#d8925c" };
  const PORTRAIT_DIR = "assets/art/leaders/portraits/";

  // {L} = the losers, {l} = one loser. Playful, never cruel.
  const TAUNTS = {
    Humanum: [
      "Kneel, {L}. The Legion does not lose, and it certainly does not lose to you.",
      "{L}, I've seen recruits on their first day put up a better fight.",
      "Write this down, {L}: discipline beats whatever that was.",
      "Was that a battle plan, {l}, or did you just throw your cards at the board?"
    ],
    Nereids: [
      "The tide came in, {L}, and you went under. Like everything does.",
      "{L}, you fought like driftwood. Floating. Aimless. Soggy.",
      "The sea will remember this day. It will remember you were bad at it.",
      "Hold your breath, {L}. Oh wait, you're already drowning."
    ],
    Daemons: [
      "Burn, {L}! Though honestly, you were already toast.",
      "{L}, I've had candles put up more of a fight than you.",
      "Your souls aren't even worth collecting, {L}. Too much smoke, not enough fire.",
      "Ashes to ashes, {l}. Mostly yours."
    ],
    Sylphs: [
      "You never saw it coming, {L}. Lightning rarely asks permission.",
      "{L}, that was a breeze. Literally. I barely tried.",
      "The storm passes. Your dignity does not come back with it.",
      "Struck down, {l}. And the forecast for your rematch? Also bad."
    ],
    Dwarves: [
      "It is in the book now, {L}. Volume ten opens with your name.",
      "{L}, I have fought doors that hit back harder.",
      "Sturdy effort, {l}. Poor materials.",
      "We were here before you, {L}, and we will be here after. Mind the step."
    ],
    Duneborn: [
      "Everything returns to the sand, {L}. You just got there early.",
      "{L}, I've seen mirages put up more of a fight. At least they were there.",
      "Cut off one head, {l}, and two more laugh at you.",
      "The desert keeps what it takes, {L}. Enjoy the view from under it."
    ],
    Elphin: [
      "The forest is ancient, {L}. It has seen better players than you. Mostly squirrels.",
      "{L}, you stumbled into my woods and fell over every root. On purpose, I assume.",
      "Rest now, {L}. You'll make excellent compost.",
      "I'd say well played, {l}, but the trees would know I was lying."
    ],
    default: [
      "Is that it, {L}? I was just warming up.",
      "Better luck next time, {L}. You'll need a lot of it."
    ]
  };

  let shownFor = "";

  function viewer() {
    const online = window.CornOnline?.session;
    if (online?.active && online.roomStarted) return online.assignedPlayer;
    // v0.163: against the bot, the human seat (so losing to the bot says Defeat).
    const bots = String(state?.matchSetup?.botControls || "").split(/[,\s]+/).filter(Boolean);
    if (bots.length) return Object.keys(state.players || {}).find((s) => !bots.includes(s)) || null;
    return null;
  }

  function leaderOf(seat) {
    return (state.units || []).find((u) => u.type === "Leader" && u.owner === seat) || null;
  }
  function leaderName(seat) {
    const id = state.players?.[seat]?.leaderId;
    return LEADER_DB?.[id]?.name || leaderOf(seat)?.name || SEAT_NAMES[seat];
  }
  function portrait(seat) {
    const unit = leaderOf(seat);
    const id = unit?.cardId || state.players?.[seat]?.leaderId;
    const fallback = (() => {
      try { const card = CARD_DB?.[id] || LEADER_DB?.[id]; return (typeof v050CardImageSrc === "function" && card && v050CardImageSrc(card)) || ""; } catch { return ""; }
    })();
    return { primary: id ? `${PORTRAIT_DIR}${id}.png` : "", fallback };
  }
  const escapeText = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function loserList(seats) {
    const names = seats.map((s) => leaderName(s).split(",")[0]);
    if (names.length <= 1) return names[0] || "you";
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  function stats(winner) {
    const out = [`Won in round ${state.turnNumber || "?"}`];
    try {
      const a = window.CornMatchLog?.buildPayload?.()?.matchAnalytics?.players?.[winner] || null;
      if (a) {
        const dmg = (a.combatDamageDealt || 0) + (a.spellAndAbilityDamageDealt || 0);
        if (dmg) out.push(`${dmg} damage dealt`);
        if (a.cardsPlayed) out.push(`${a.cardsPlayed} cards played`);
      }
    } catch { /* no analytics */ }
    const leader = leaderOf(winner);
    const all = window.CornDwarfLeaders?.tuning.legend; // v0.197: Skidbladnir's other way to win
    if (all && (leader?.keywords?.Legend || 0) >= all) out.push(`Won by legend: ${all} Legend Tokens`);
    if (leader) out.push(`Leader on ${Math.max(0, leader.health)}/${leader.maxHealth || leader.health} health`);
    return out;
  }

  function installStyles() {
    if (document.getElementById("vicStyles")) return;
    const style = document.createElement("style");
    style.id = "vicStyles";
    style.textContent = `
      body:has(#vicScreen) #v062WinPrompt { display: none; }
      #vicScreen { position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; overflow: hidden;
        background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--vic) 28%, #120d06) 0%, rgba(8,6,3,.93) 62%);
        animation: vicFade .45s ease-out both; font-family: Georgia, serif; color: #f6ecd2; }
      #vicScreen .vic-rays { position: absolute; left: 50%; top: 42%; width: 1600px; height: 1600px; margin: -800px 0 0 -800px;
        background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--vic) 38%, transparent) 0deg 7deg, transparent 7deg 18deg);
        mask: radial-gradient(circle, #000 0%, transparent 58%); -webkit-mask: radial-gradient(circle, #000 0%, transparent 58%);
        animation: vicSpin 26s linear infinite; opacity: .75; }
      #vicScreen .vic-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 12px; max-width: min(860px, 96vw); text-align: center; }
      #vicScreen .vic-title { font-size: clamp(44px, 8vw, 96px); font-weight: 800; letter-spacing: .08em; line-height: 1;
        background: linear-gradient(180deg, #fff8dc 0%, var(--vic) 55%, color-mix(in srgb, var(--vic) 60%, #000) 100%);
        -webkit-background-clip: text; background-clip: text; color: transparent;
        filter: drop-shadow(0 4px 18px color-mix(in srgb, var(--vic) 70%, transparent));
        animation: vicSlam .7s cubic-bezier(.2,1.6,.4,1) .15s both; }
      #vicScreen .vic-sub { font-size: 18px; opacity: .9; animation: vicFade .5s ease-out .5s both; }
      #vicScreen .vic-portrait { width: clamp(170px, 26vw, 260px); aspect-ratio: 1; border-radius: 50%; overflow: hidden;
        border: 5px solid var(--vic); box-shadow: 0 0 0 6px rgba(0,0,0,.5), 0 0 60px 10px color-mix(in srgb, var(--vic) 70%, transparent);
        animation: vicRise .8s cubic-bezier(.2,1.3,.4,1) .3s both, vicPulse 2.4s ease-in-out 1.2s infinite; background: #222; }
      #vicScreen .vic-portrait img { width: 100%; height: 100%; object-fit: cover; object-position: 50% 18%; }
      #vicScreen .vic-name { font-size: 22px; font-weight: 700; color: var(--vic); animation: vicFade .4s ease-out .8s both; }
      #vicScreen .vic-bubble { position: relative; padding: 16px 22px; border-radius: 16px; background: #fbf3dc; color: #2a1c08;
        font-size: clamp(17px, 2.2vw, 22px); font-style: italic; min-height: 1.4em; box-shadow: 0 8px 30px rgba(0,0,0,.5);
        animation: vicPop .35s cubic-bezier(.2,1.5,.4,1) 1s both; }
      #vicScreen .vic-bubble::before { content: ""; position: absolute; left: 50%; top: -12px; margin-left: -12px;
        border: 12px solid transparent; border-top: 0; border-bottom-color: #fbf3dc; }
      #vicScreen .vic-bubble .caret { display: inline-block; width: 2px; height: 1em; background: #2a1c08; vertical-align: -2px; animation: vicBlink .7s steps(1) infinite; }
      #vicScreen .vic-table { border-collapse: collapse; font: 600 13px/1.3 system-ui, sans-serif; color: #f1e6c8; background: rgba(10, 7, 3, .72); border-radius: 10px; overflow: hidden; animation: vicFade .5s ease-out 1.8s both; }
      #vicScreen .vic-table th { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #d8c79c; padding: 6px 9px; border-bottom: 1px solid rgba(233, 200, 115, .35); }
      #vicScreen .vic-table td { padding: 5px 9px; text-align: center; border-top: 1px solid rgba(255, 255, 255, .06); }
      #vicScreen .vic-table td:nth-child(2) { text-align: left; white-space: nowrap; }
      #vicScreen .vic-table tr.win td { color: #ffe39a; background: color-mix(in srgb, var(--vic) 18%, transparent); }
      #vicScreen .vic-stats { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; animation: vicFade .5s ease-out 1.6s both; }
      #vicScreen .vic-stats span { padding: 4px 12px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--vic) 60%, transparent);
        background: rgba(0,0,0,.35); font: 600 13px system-ui, sans-serif; }
      #vicScreen .vic-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; animation: vicFade .5s ease-out 1.8s both; }
      #vicScreen .vic-actions button { font: 700 15px system-ui, sans-serif !important; padding: 10px 20px !important; border-radius: 10px !important; cursor: pointer;
        border: 2px solid var(--vic) !important; background: var(--vic) !important; color: #1a1206 !important; box-shadow: none !important; min-height: 0 !important; width: auto !important; }
      #vicScreen .vic-actions button.ghost { background: rgba(0,0,0,.45) !important; color: #f6ecd2 !important; }
      #vicScreen .vic-table-wrap { max-width: 96vw; overflow-x: auto; border-radius: 10px; }
      @media (max-width: 640px) { #vicScreen .vic-card { gap: 8px; } #vicScreen .vic-portrait { width: 140px; } #vicScreen .vic-table { font-size: 11.5px; } #vicScreen .vic-table th, #vicScreen .vic-table td { padding: 4px 5px; } }
      #vicScreen .vic-confetti { position: absolute; top: -20px; width: 10px; height: 16px; border-radius: 2px; pointer-events: none;
        animation: vicFall linear forwards; }
      @keyframes vicFade { from { opacity: 0 } to { opacity: 1 } }
      @keyframes vicSpin { to { transform: rotate(360deg) } }
      @keyframes vicSlam { from { opacity: 0; transform: scale(2.6) } to { opacity: 1; transform: scale(1) } }
      @keyframes vicRise { from { opacity: 0; transform: translateY(80px) scale(.6) } to { opacity: 1; transform: none } }
      @keyframes vicPulse { 50% { box-shadow: 0 0 0 6px rgba(0,0,0,.5), 0 0 90px 22px color-mix(in srgb, var(--vic) 80%, transparent) } }
      @keyframes vicPop { from { opacity: 0; transform: scale(.6) } to { opacity: 1; transform: none } }
      @keyframes vicBlink { 50% { opacity: 0 } }
      @keyframes vicFall { to { transform: translate(var(--dx), 110vh) rotate(var(--rot)); } }
      @media (prefers-reduced-motion: reduce) { #vicScreen *, #vicScreen { animation-duration: .01s !important; animation-iteration-count: 1 !important; } }
    `;
    document.head.appendChild(style);
  }

  function confetti(root, color) {
    const colors = [color, "#fff3c4", "#ffffff", color, "#ffd76a"];
    for (let i = 0; i < 110; i++) {
      const piece = document.createElement("div");
      piece.className = "vic-confetti";
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty("--dx", `${(Math.random() - 0.5) * 240}px`);
      piece.style.setProperty("--rot", `${Math.random() * 1440 - 720}deg`);
      piece.style.animationDuration = `${2.6 + Math.random() * 2.6}s`;
      piece.style.animationDelay = `${0.2 + Math.random() * 1.8}s`;
      piece.style.width = `${6 + Math.random() * 8}px`;
      root.appendChild(piece);
    }
  }

  function typeOut(el, text) {
    let i = 0;
    el.innerHTML = `<span></span><span class="caret"></span>`;
    const span = el.firstChild;
    const tick = () => {
      if (!el.isConnected) return;
      i += 1;
      span.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(tick, /[.,!?]/.test(text[i - 1]) ? 160 : 28);
      else setTimeout(() => el.querySelector(".caret")?.remove(), 1600);
    };
    setTimeout(tick, 1150);
  }

  // The log already plays the win (or lose) jingle; a winner also gets a choir.
  function fanfare(won) {
    const sm = window.CornSoundMotion;
    if (!sm?.play || !won) return;
    sm.play("spellChant", 0.3, 0.9);
    sm.play("win", 1.4, 0.8);
  }

  // v0.151: every player's place and stats. Later eliminations place higher; the winner
  // is first.
  // v0.168 co-op: in a 2 v 2 the winner's teammate wins too.
  const sameSide = (s, winner) => s === winner || (!!state?.teams && typeof isFoe === "function" && !isFoe(s, winner));
  function standingsHtml(winner) {
    let players = {};
    try { players = window.CornMatchLog?.buildPayload?.()?.matchAnalytics?.players || {}; } catch { players = {}; }
    const seats = Object.keys(state.players || {}).filter((s) => /^P[1-6]$/.test(s));
    const outRound = (s) => sameSide(s, winner) ? (s === winner ? Infinity : 1e9) : Number(players[s]?.eliminatedInRound) || (state.turnNumber || 0) + 0.5;
    const order = seats.slice().sort((a, b) => outRound(b) - outRound(a));
    const place = ["1st", "2nd", "3rd", "4th"];
    const rows = order.map((s, i) => {
      const a = players[s] || {};
      const dmg = (a.combatDamageDealt || 0) + (a.spellAndAbilityDamageDealt || 0);
      const end = sameSide(s, winner) ? (state.teams ? "Winning team" : "Winner") : a.eliminatedInRound ? `Out round ${a.eliminatedInRound}${a.eliminatedBy ? ` (${a.eliminatedBy})` : ""}` : "Lost";
      return `<tr class="${sameSide(s, winner) ? "win" : ""}"><td>${place[i]}</td><td><b>${escapeText(leaderName(s).split(",")[0])}</b>${viewer() === s ? " (you)" : ""}</td>
        <td>${dmg}</td><td>${a.leaderDamageDealt || 0}</td><td>${a.kills || 0}</td><td>${a.unitsLost || 0}</td><td>${a.cardsPlayed || 0}</td><td>${a.manaSpent || 0}</td><td>${a.manaFromWells || 0}</td><td>${a.healingDone || 0}</td><td>${escapeText(end)}</td></tr>`;
    }).join("");
    return `<div class="vic-table-wrap"><table class="vic-table"><thead><tr><th>Place</th><th>Player</th><th>Damage</th><th>To Leaders</th><th>Kills</th><th>Lost</th><th>Cards</th><th>Mana</th><th>Wells</th><th>Healing</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function show(winner) {
    installStyles();
    document.getElementById("vicScreen")?.remove();
    const faction = state.players?.[winner]?.faction;
    const color = FACTION_COLORS[faction] || "#ffd76a";
    const losers = Object.keys(state.players || {}).filter((s) => !sameSide(s, winner));
    const partner = state.teams ? Object.keys(state.players || {}).find((s) => s !== winner && sameSide(s, winner)) : null;
    const winName = partner ? `${leaderName(winner).split(",")[0]} & ${leaderName(partner).split(",")[0]}` : leaderName(winner);
    const lines = TAUNTS[faction] || TAUNTS.default;
    const taunt = lines[Math.floor(Math.random() * lines.length)]
      .replace(/\{L\}/g, loserList(losers))
      .replace(/\{l\}/g, losers.length === 1 ? loserList(losers) : "all of you");
    const me = viewer();
    const won = !me || sameSide(me, winner);
    const title = won ? "Victory!" : "Defeat";
    const sub = !me ? `${winName} ${partner ? "win" : "wins"} the match` : won ? (partner ? "Your team wins the match" : "You win the match") : `${winName} ${partner ? "win" : "wins"} the match`;
    const pic = portrait(winner);

    const root = document.createElement("div");
    root.id = "vicScreen";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", `${winName} ${partner ? "win" : "wins"}`);
    root.style.setProperty("--vic", color);
    root.innerHTML = `
      <div class="vic-rays"></div>
      <div class="vic-card">
        <div class="vic-title">${escapeText(title)}</div>
        <div class="vic-sub">${escapeText(sub)}</div>
        <div class="vic-portrait"><img alt=""></div>
        <div class="vic-name">${escapeText(winName)}</div>
        <div class="vic-bubble" aria-live="polite"></div>
        <div class="vic-stats">${stats(winner).map((s) => `<span>${escapeText(s)}</span>`).join("")}</div>
        ${standingsHtml(winner)}
        <div class="vic-actions">${window.CornOnline?.session?.active ? "" : `<button type="button" class="vic-rematch">Rematch</button>`}<button type="button" class="ghost vic-close">Back to the board</button><button type="button" class="ghost vic-menu">Main menu</button><button type="button" class="ghost vic-log">⤓ Log</button></div>
      </div>`;
    const img = root.querySelector(".vic-portrait img");
    img.onerror = () => { if (pic.fallback && img.src !== new URL(pic.fallback, location.href).href) img.src = pic.fallback; else img.remove(); };
    img.src = pic.primary || pic.fallback;
    root.querySelector(".vic-close").addEventListener("click", () => root.remove());
    // v0.163: Rematch (same Leaders, decks and board settings) and Main menu.
    root.querySelector(".vic-rematch")?.addEventListener("click", () => { root.remove(); try { resetGame(); } catch (error) { console.error(error); } });
    root.querySelector(".vic-menu").addEventListener("click", () => { root.remove(); if (window.CornTitle) window.CornTitle.show(); else try { showSetupScreen(true); } catch {} });
    root.querySelector(".vic-log").addEventListener("click", () => {
      try { window.CornMatchLog?.export?.(); } catch (error) { if (typeof exportMatchLog === "function") exportMatchLog(); }
    });
    document.body.appendChild(root);
    if (won && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) confetti(root, color);
    typeOut(root.querySelector(".vic-bubble"), `“${taunt}”`);
    fanfare(won);
  }

  function update() {
    if (typeof state === "undefined" || !state?.winner) {
      // v0.180.5: a new game (a co-op Harvest Run's next fight arrives by snapshot) clears an old screen.
      shownFor = "";
      document.getElementById("vicScreen")?.remove();
      return;
    }
    // Harvest Run fights end on the run's own reward screen (playtest: the match's Victory screen
    // was still up when the next co-op fight began).
    if (state.matchSetup?.harvestRun) return;
    const key = `${state.matchSetup?.createdAt || ""}|${state.winner}`;
    if (key === shownFor) return;
    shownFor = key;
    // Let the final blow land first; skip it if a new game began meanwhile.
    setTimeout(() => { if (state?.winner && `${state.matchSetup?.createdAt || ""}|${state.winner}` === key) show(state.winner); }, 900);
  }

  if (typeof render === "function" && !render.__vicWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { update(); } catch (error) { console.warn("Victory screen:", error); }
      return result;
    };
    render.__vicWrapped = true;
  }

  window.CornVictory = { show, taunts: TAUNTS };
})();
