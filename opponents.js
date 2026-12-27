// v0.165 — Named bot opponents.
//
// In Versus Bot every active Leader is an opponent with a play style that fits them
// (the planner bot's Tactician, Rusher or Warden weights) and a few lines they say
// during the match. Match Setup shows them as a gallery above the players when
// "Play against bot" is ticked: picking one sets Player 2's faction, Leader, deck
// and the bot style. Difficulty stays the player's choice.
(function () {
  "use strict";
  if (!window.LEADER_DB || typeof render !== "function") return;

  const STYLE_NOTE = {
    tactician: "Tactician: weighs every trade and spends its Mana well.",
    rusher: "Rusher: goes straight for your Leader and takes risks to get there.",
    warden: "Warden: holds ground, guards its Leader and grabs the Mana Wells."
  };
  const OPPONENTS = {
    humanum_darius: { style: "warden", kill: "Hold the line. Theirs just broke.", hurt: "A scratch. The Legion has bled before." },
    humanum_seraphine: { style: "tactician", kill: "Rest now. I will pray for you later.", hurt: "Light, lend me a little more." },
    nereid_leader: { style: "tactician", kill: "Swept away.", hurt: "The tide goes out. It always comes back." },
    nereid_ondine: { style: "rusher", kill: "Down into the dark with you.", hurt: "Now you have made the deep angry." },
    elphin_nyxa: { style: "rusher", kill: "You never even saw me.", hurt: "So you can find me after all." },
    elphin_oakheart: { style: "warden", kill: "Root and ruin.", hurt: "Old bark. Thick bark." },
    daemon_malgrith: { style: "tactician", kill: "Another offering for the pyre.", hurt: "Pain is only another kind of prayer." },
    daemon_karzul: { style: "rusher", kill: "Ash! More ash!", hurt: "You will burn for that." },
    sylph_zephyra: { style: "rusher", kill: "Blown away like chaff.", hurt: "Just a gust. Try harder." },
    sylph_voltaris: { style: "tactician", kill: "Struck. Next!", hurt: "Thunder answers thunder." },
    dune_sehkara: { style: "warden", kill: "Feed, my little ones.", hurt: "Every head you take, two grow back." },
    dune_yusef: { style: "tactician", kill: "The sand saw that coming.", hurt: "I foresaw this. Mostly." },
    dwarf_motsognir: { style: "tactician", kill: "Struck once. That is all it takes.", hurt: "That dent goes in the book." },
    dwarf_magda: { style: "warden", kill: "I will build something nice on top of you.", hurt: "Cracks. I can fix cracks." },
    dwarf_skidbladnir: { style: "rusher", kill: "That one will need its own verse.", hurt: "Good. A saga with no wounds is a shopping list." }
  };
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const $ = (id) => document.getElementById(id);
  const portrait = (id) => `assets/art/leaders/portraits/${id}.png`;
  const list = () => Object.keys(OPPONENTS).filter((id) => LEADER_DB[id] && !LEADER_DB[id].archived)
    .sort((a, b) => FACTIONS.indexOf(LEADER_DB[a].faction) - FACTIONS.indexOf(LEADER_DB[b].faction));

  // ---- the gallery ---------------------------------------------------------------------------
  function setSelect(el, value) {
    if (!el || el.value === value) return;
    el.value = value;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  // v0.167.3: "Random" picks an opponent when the match starts, so it's a surprise until the
  // vs screen. Remembered between visits; picking a named opponent turns it off.
  const RANDOM_KEY = "cornOpRandom";
  let randomOn = localStorage.getItem(RANDOM_KEY) === "1";
  function setRandom(on) {
    randomOn = on;
    localStorage.setItem(RANDOM_KEY, on ? "1" : "0");
    sync();
  }
  function rollRandom() {
    const mine = $("setupP1Leader")?.value;
    const pool = list().filter((id) => id !== mine);
    if (!pool.length) return;
    choose(pool[Math.floor(Math.random() * pool.length)]);
  }
  // Roll just before Start reads the setup (capture phase runs before the button's own handler).
  document.addEventListener("click", (e) => {
    if (!randomOn || !e.target.closest?.("#setupStartBtn")) return;
    if (!$("setupBotOpponent")?.checked || window.CornOnline?.session?.active) return;
    rollRandom();
  }, true);
  function choose(id) {
    const leader = LEADER_DB[id];
    const o = OPPONENTS[id];
    if (!leader || !o) return;
    setSelect($("setupP2Faction"), leader.faction);
    setSelect($("setupP2Leader"), id);
    const deck = $("setupP2Deck");
    if (deck && [...deck.options].some((opt) => opt.value === `leader_${id}`)) setSelect(deck, `leader_${id}`);
    window.CornPlanner?.setSetting?.({ personality: o.style });
    sync();
  }
  function build() {
    const grid = document.querySelector("#setupScreen .setup-grid");
    if (!grid || $("opGallery")) return;
    const box = document.createElement("section");
    box.id = "opGallery";
    box.innerHTML = `<h3>Choose your opponent</h3>
      <div class="op-list"><button type="button" data-op-random="1" title="A random opponent, picked when the match starts">
          <span class="op-dice">🎲</span><b>Random</b><small>Surprise me</small></button>${list().map((id) => {
        const l = LEADER_DB[id];
        return `<button type="button" data-op="${esc(id)}" data-faction="${esc(l.faction)}" title="${esc(l.name)} (${esc(l.faction)}). ${esc(STYLE_NOTE[OPPONENTS[id].style])}">
          <img src="${esc(portrait(id))}" alt="" loading="lazy"><b>${esc(l.name.split(",")[0])}</b><small>${esc(l.faction)} · ${esc(OPPONENTS[id].style[0].toUpperCase() + OPPONENTS[id].style.slice(1))}</small></button>`;
      }).join("")}</div>
      <p class="op-note"></p>`;
    box.addEventListener("click", (e) => {
      if (e.target.closest("[data-op-random]")) { setRandom(!randomOn); return; }
      const b = e.target.closest("[data-op]");
      if (b) { randomOn = false; localStorage.setItem(RANDOM_KEY, "0"); choose(b.dataset.op); }
    });
    grid.parentNode.insertBefore(box, grid);
    $("setupP2Leader")?.addEventListener("change", sync);
    $("setupBotOpponent")?.addEventListener("change", sync);
    sync();
  }
  function sync() {
    const box = $("opGallery");
    if (!box) return;
    box.hidden = !$("setupBotOpponent")?.checked;
    const id = $("setupP2Leader")?.value;
    for (const b of box.querySelectorAll("[data-op]")) b.classList.toggle("on", !randomOn && b.dataset.op === id);
    box.querySelector("[data-op-random]")?.classList.toggle("on", randomOn);
    const o = OPPONENTS[id];
    const l = LEADER_DB[id];
    box.querySelector(".op-note").textContent = randomOn ? "A random opponent is picked when the match starts." : o && l ? `${l.name}. ${STYLE_NOTE[o.style]}` : "";
  }
  const style = document.createElement("style");
  style.textContent = `
    #opGallery { margin: 0 0 14px; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(214,172,84,.45); background: rgba(16,11,5,.55); }
    #opGallery[hidden] { display: none; }
    #opGallery h3 { margin: 0 0 8px; font: 700 18px Georgia, serif; color: #f6d77a; }
    #opGallery .op-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }
    #opGallery button { all: unset; cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 4px 7px; border-radius: 10px; text-align: center;
      border: 1px solid rgba(214,172,84,.25); background: rgba(0,0,0,.3) !important; color: #f3e7c9 !important; }
    #opGallery button img { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; object-position: 50% 20%; border: 2px solid rgba(214,172,84,.5); }
    #opGallery button b { font: 700 12.5px Georgia, serif; line-height: 1.15; }
    #opGallery button small { font-size: 10.5px; opacity: .75; }
    #opGallery .op-dice { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 50%; font-size: 32px; border: 2px dashed rgba(214,172,84,.6); background: rgba(60,44,16,.5); }
    #opGallery button.on .op-dice { border-color: #f6d77a; border-style: solid; }
    #opGallery button:hover { border-color: #f6d77a; }
    #opGallery button.on { border-color: #f6d77a; background: rgba(120,90,30,.45) !important; box-shadow: 0 0 0 1px #f6d77a inset; }
    #opGallery button.on img { border-color: #f6d77a; }
    #opGallery .op-note { margin: 8px 0 0; font-size: 13px; opacity: .9; min-height: 1.2em; }
    .op-bubble { position: fixed; z-index: 9400; max-width: 260px; padding: 9px 13px; border-radius: 12px; background: #fbf3dc; color: #2a1c08;
      font: italic 15px/1.35 Georgia, serif; box-shadow: 0 8px 24px rgba(0,0,0,.5); pointer-events: none; animation: opPop .3s ease-out both, opOut .4s ease-in 3.2s forwards; }
    @keyframes opPop { from { opacity: 0; transform: scale(.7); } }
    @keyframes opOut { to { opacity: 0; } }
  `;
  document.head.appendChild(style);
  build();
  document.addEventListener("DOMContentLoaded", build);

  // ---- lines during the match ----------------------------------------------------------------
  const botSeats = () => (typeof v058BotSeats === "function" ? v058BotSeats() : []) || [];
  const off = () => !!(window.CornSim?.running || state?.matchSetup?.harvestRun || state?.matchSetup?.puzzle || window.top !== window);
  let last = { key: "", humans: null, hurt: {}, saidTurn: -9 };
  function say(seat, text) {
    if (!text) return;
    document.querySelector(".op-bubble")?.remove();
    const banner = document.querySelector(`.lb-banner[data-seat="${seat}"]`);
    const r = banner?.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "op-bubble";
    el.textContent = `“${text}”`;
    document.body.appendChild(el);
    const w = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r ? r.left + r.width / 2 - w / 2 : innerWidth - w - 20))}px`;
    el.style.top = `${r ? r.bottom + 8 : 80}px`;
    el.addEventListener("animationend", (e) => { if (e.animationName === "opOut") el.remove(); });
    last.saidTurn = state.turnNumber || 0;
  }
  function watch() {
    if (typeof state === "undefined" || !state?.players || off()) return;
    const bots = botSeats();
    if (!bots.length) return;
    const key = state.matchSetup?.createdAt || "";
    const humanUnits = state.units.filter((u) => u.alive && !bots.includes(u.owner) && u.type !== "Leader").length;
    if (key !== last.key) { last = { key, humans: humanUnits, hurt: {}, saidTurn: -9 }; return; }
    const active = state.activePlayer;
    if (bots.includes(active) && !state.winner) {
      const o = OPPONENTS[state.players[active]?.leaderId];
      const leader = state.units.find((u) => u.type === "Leader" && u.owner === active);
      const quiet = (state.turnNumber || 0) - last.saidTurn < 2;
      if (o && humanUnits < last.humans && !quiet) say(active, o.kill);
      else if (o && leader && !last.hurt[active] && leader.health <= (leader.maxHealth || 12) / 2) { last.hurt[active] = true; say(active, o.hurt); }
    }
    last.humans = humanUnits;
  }
  const prevRender = render;
  render = function () {
    const result = prevRender.apply(this, arguments);
    try { watch(); } catch (error) { console.warn("Opponents:", error); }
    return result;
  };

  // ---- v0.166 online emotes -----------------------------------------------------------------
  // A fixed list (no typing), so there is nothing to moderate. Your Leader's two lines are quips.
  const EMOTES = [
    ["hello", "Greetings!"], ["luck", "Good luck!"], ["well", "Well played."], ["thanks", "Thanks!"],
    ["oops", "Oops."], ["think", "Let me think…"], ["quip_kill", null], ["quip_hurt", null]
  ];
  const MUTE_KEY = "cornEmotesMuted";
  const emoteText = (seat, id) => {
    if (id.startsWith("quip_")) return OPPONENTS[state.players?.[seat]?.leaderId]?.[id.slice(5)] || null;
    return EMOTES.find(([k]) => k === id)?.[1] || null;
  };
  function receiveEmote(seat, id) {
    if (localStorage.getItem(MUTE_KEY) === "1") return;
    say(seat, emoteText(seat, id));
  }
  function sendEmote(id) {
    const on = window.CornOnline?.session;
    if (!on?.active || !on.roomStarted) return;
    try { window.CornOnline.send({ type: "EMOTE", roomCode: on.roomCode, emote: id }); } catch {}
    say(on.assignedPlayer, emoteText(on.assignedPlayer, id));
    document.getElementById("opEmotes")?.classList.remove("open");
  }
  function emoteUi() {
    const on = window.CornOnline?.session;
    const show = !!(on?.active && on.roomStarted && !state.winner);
    let box = document.getElementById("opEmotes");
    if (!show) { if (box) box.hidden = true; return; }
    if (!box) {
      box = document.createElement("div");
      box.id = "opEmotes";
      box.innerHTML = `<button type="button" class="op-emote-btn" aria-label="Emotes" title="Emotes">💬</button><div class="op-emote-list" role="menu"></div>`;
      box.querySelector(".op-emote-btn").addEventListener("click", () => { fillEmotes(box); box.classList.toggle("open"); });
      box.querySelector(".op-emote-list").addEventListener("click", (e) => {
        const b = e.target.closest("[data-emote]");
        if (b) return sendEmote(b.dataset.emote);
        if (e.target.closest("[data-emote-mute]")) {
          localStorage.setItem(MUTE_KEY, localStorage.getItem(MUTE_KEY) === "1" ? "0" : "1");
          fillEmotes(box);
        }
      });
      document.body.appendChild(box);
    }
    box.hidden = false;
  }
  function fillEmotes(box) {
    const seat = window.CornOnline?.session?.assignedPlayer;
    const muted = localStorage.getItem(MUTE_KEY) === "1";
    box.querySelector(".op-emote-list").innerHTML = EMOTES.map(([id]) => {
      const text = emoteText(seat, id);
      return text ? `<button type="button" role="menuitem" data-emote="${id}"${id.startsWith("quip_") ? ' class="quip"' : ""}>${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c])}</button>` : "";
    }).join("") + `<button type="button" class="mute" data-emote-mute="1">${muted ? "Show the other player's emotes" : "Mute the other player's emotes"}</button>`;
  }
  setInterval(emoteUi, 1000);
  const emoteStyle = document.createElement("style");
  emoteStyle.textContent = `
    #opEmotes { position: fixed; right: 14px; bottom: 96px; z-index: 70; }
    #opEmotes[hidden] { display: none; }
    #opEmotes .op-emote-btn { all: unset; cursor: pointer; width: 42px; height: 42px; display: grid; place-items: center; font-size: 20px; border-radius: 50%;
      background: rgba(16,11,5,.9) !important; border: 1px solid #c99a3a; box-shadow: 0 4px 14px rgba(0,0,0,.5); }
    #opEmotes .op-emote-list { display: none; position: absolute; right: 0; bottom: 50px; width: 250px; max-height: 60vh; overflow: auto; padding: 6px; border-radius: 12px;
      background: rgba(16,11,5,.96); border: 1px solid #c99a3a; box-shadow: 0 10px 30px rgba(0,0,0,.6); }
    #opEmotes.open .op-emote-list { display: grid; gap: 4px; }
    #opEmotes .op-emote-list button { all: unset; cursor: pointer; padding: 7px 10px; border-radius: 8px; color: #f3e7c9 !important; font: 600 13.5px/1.3 system-ui, sans-serif; background: rgba(255,255,255,.04) !important; }
    #opEmotes .op-emote-list button:hover { background: rgba(214,172,84,.2) !important; }
    #opEmotes .op-emote-list button.quip { font-style: italic; color: #f6d77a !important; }
    #opEmotes .op-emote-list button.mute { font-weight: 500; font-size: 12px; opacity: .7; text-align: center; }
  `;
  document.head.appendChild(emoteStyle);

  window.CornOpponents = { OPPONENTS, STYLE_NOTE, choose, say, sendEmote, receiveEmote, EMOTES };
})();
