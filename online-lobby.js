// v0.145 Online lobby (playtest: "players don't know who they are, they need
// to select their own Leader and deck; a drafted deck doesn't boot").
//
// - A banner on the Start Match screen says which seat you are, in your seat's
//   colour, and what to do next. Your own seat's column is highlighted.
// - Every player picks their own Faction, Leader and deck. The picks go to the
//   server (SEAT_CHOICE) and the host's screen fills them in; the host can no
//   longer change another player's picks.
// - Choosing "Draft a deck" online opens the draft on your own screen. The host
//   can't start until every player has finished drafting.
(function () {
  "use strict";

  const VERSION = "0.145.2";
  const SEAT_NAMES = { P1: "Player 1", P2: "Player 2", P3: "Player 3", P4: "Player 4", P5: "Player 5", P6: "Player 6" };
  const SEAT_COLORS = { P1: "#5ca8ff", P2: "#ff6b6b", P3: "#58c27d", P4: "#c58cff", P5: "#f39c4a", P6: "#46c8d4" };
  const PICKS = ["Faction", "Leader", "Deck"];
  let lastStatus = null;
  let applied = {};
  let sentKey = "";
  let drafting = false;
  let noticeText = "";

  const session = () => window.CornOnline?.session || null;
  const el = (id) => document.getElementById(id);
  const inLobby = () => { const s = session(); return !!(s?.active && s.assignedPlayer && !s.roomStarted); };
  const draftValue = () => window.CornDraft?.DRAFT_VALUE || "__draft__";
  const fieldsetOf = (seat) => el(`setup${seat}Faction`)?.closest("fieldset") || null;

  // ---- sending my picks ------------------------------------------------------------
  function myChoice() {
    const seat = session()?.assignedPlayer;
    if (!seat) return null;
    const deckId = el(`setup${seat}Deck`)?.value || "";
    const deck = window.DECK_DB?.[deckId];
    return {
      faction: el(`setup${seat}Faction`)?.value || "",
      leader: el(`setup${seat}Leader`)?.value || "",
      deck: deckId,
      drafting: drafting || deckId === draftValue(),
      cardIds: deck?.drafted || window.CornDecks?.isPlayerMade(deckId) ? [...deck.cardIds] : null,
      // v0.154: a custom deck travels as its card list; the host checks it is legal.
      custom: deck && !deck.drafted && window.CornDecks?.isPlayerMade(deckId) ? { name: deck.name } : null
    };
  }
  function sendChoice(force) {
    const s = session();
    if (!inLobby() || !s.connected) return;
    const choice = myChoice();
    const key = JSON.stringify(choice);
    if (!force && key === sentKey) return;
    try {
      window.CornOnline.send({ type: "SEAT_CHOICE", roomCode: s.roomCode, choice });
      sentKey = key;
    } catch (error) { console.warn("online-lobby: could not send picks", error); }
  }

  async function draftMyDeck() {
    const s = session();
    const seat = s.assignedPlayer;
    const faction = el(`setup${seat}Faction`)?.value;
    if (!window.CornDraft?.runDraftUI || drafting) return;
    drafting = true;
    sendChoice(true);
    refreshBanner();
    try {
      const result = await window.CornDraft.runDraftUI(seat, faction, `${s.roomCode}|${seat}|${Date.now()}`);
      window.CornDraft.registerDraftedDeck(seat, result.faction, result.leader, result.cardIds);
      notice("");
    } catch (error) {
      // Cancelled: back to the faction's first deck.
      const deckEl = el(`setup${seat}Deck`);
      if (deckEl) deckEl.value = [...deckEl.options].find((o) => o.value !== draftValue())?.value || "";
      notice(error?.message || "Draft cancelled.");
    } finally {
      drafting = false;
      sendChoice(true);
      refreshBanner();
    }
  }

  document.addEventListener("change", (event) => {
    if (!inLobby()) return;
    const seat = session().assignedPlayer;
    const id = event.target?.id || "";
    if (!PICKS.some((p) => id === `setup${seat}${p}`)) return;
    if (id === `setup${seat}Deck` && event.target.value === draftValue()) { draftMyDeck(); return; }
    // Faction changes repopulate Leader and Deck first; send once they settle.
    setTimeout(() => sendChoice(false), 50);
  });

  // ---- the host fills in everyone else's picks ----------------------------------------------
  function applyChoice(seat, choice) {
    const key = JSON.stringify(choice);
    if (applied[seat] === key) return;
    applied[seat] = key;
    // The online input guard blocks changes to another player's column; these
    // come from that player, so let them through.
    const s = session();
    const wasRemote = s.applyingRemote;
    s.applyingRemote = true;
    try { applyChoiceNow(seat, choice); } finally { s.applyingRemote = wasRemote; }
  }
  function applyChoiceNow(seat, choice) {
    const set = (pick, value) => {
      const node = el(`setup${seat}${pick}`);
      if (!node || !value || ![...node.options].some((o) => o.value === value)) return false;
      if (node.value !== value) { node.value = value; node.dispatchEvent(new Event("change", { bubbles: true })); }
      return true;
    };
    set("Faction", choice.faction);
    set("Leader", choice.leader);
    if (choice.custom && choice.cardIds && window.CornDecks?.registerRemote) {
      window.CornDecks.registerRemote(seat, choice);
    } else if (choice.cardIds && window.CornDraft?.registerDraftedDeck) {
      window.CornDraft.registerDraftedDeck(seat, choice.faction, choice.leader, choice.cardIds);
    } else if (choice.deck && choice.deck !== draftValue()) {
      set("Deck", choice.deck);
    }
  }

  function waitingSeats() {
    const players = lastStatus?.players || {};
    const me = session()?.assignedPlayer;
    return Object.entries(players)
      .filter(([seat, p]) => seat !== me && !p.bot && (!p.occupied || !p.choice || p.choice.drafting))
      .map(([seat, p]) => ({ seat, why: !p.occupied ? "to join" : p.choice?.drafting ? "to finish drafting" : "to choose a deck" }));
  }

  // The host can't start while another player is still choosing or drafting.
  window.addEventListener("click", (event) => {
    if (!event.target.closest?.("#setupStartBtn") || !inLobby() || session().assignedPlayer !== "P1") return;
    const waiting = waitingSeats().filter((w) => w.why !== "to join");
    if (!waiting.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    notice(`Waiting for ${waiting.map((w) => `${SEAT_NAMES[w.seat]} ${w.why}`).join(", ")}.`);
  }, true);

  function onStatus(message) {
    lastStatus = message;
    const s = session();
    if (!s?.assignedPlayer) return;
    const mine = message.players?.[s.assignedPlayer];
    if (inLobby() && mine && !mine.choice) sendChoice(true);
    if (inLobby() && s.assignedPlayer === "P1") {
      for (const [seat, p] of Object.entries(message.players || {})) {
        if (seat !== "P1" && !p.bot && p.choice) {
          try { applyChoice(seat, p.choice); } catch (error) { console.warn("online-lobby: apply failed", seat, error); }
        }
      }
    }
    refreshBanner();
  }

  // ---- the banner ---------------------------------------------------------------------
  function notice(text) {
    noticeText = text || "";
    refreshBanner();
  }

  function ensureBanner() {
    let banner = el("lobbyBanner");
    if (banner) return banner;
    const anchor = document.querySelector("#setupScreen .su-players") || document.querySelector("#setupScreen .setup-card");
    if (!anchor) return null;
    banner = document.createElement("div");
    banner.id = "lobbyBanner";
    banner.setAttribute("role", "status");
    anchor.parentNode.insertBefore(banner, anchor);
    return banner;
  }

  function refreshBanner() {
    const banner = ensureBanner();
    const s = session();
    const lobby = inLobby();
    ["P1", "P2", "P3", "P4", "P5", "P6"].forEach((seat) => {
      const fs = fieldsetOf(seat);
      if (!fs) return;
      const mine = lobby && seat === s.assignedPlayer;
      const locked = lobby && !mine && !(s.botSeats || []).includes(seat);
      fs.classList.toggle("lobby-mine", mine);
      fs.classList.toggle("lobby-locked", locked);
      fs.style.setProperty("--lobby-color", SEAT_COLORS[seat]);
      let tag = fs.querySelector(".lobby-tag");
      if (lobby) {
        if (!tag) { tag = document.createElement("div"); tag.className = "lobby-tag"; fs.prepend(tag); }
        const p = lastStatus?.players?.[seat];
        tag.textContent = mine ? "You"
          : (s.botSeats || []).includes(seat) || p?.bot ? "Bot (host picks)"
          : !p?.occupied ? "Waiting for a player to join"
          : p?.choice?.drafting ? "Drafting…"
          : p?.choice ? "Picked by this player" : "Choosing…";
      } else if (tag) tag.remove();
    });
    if (!banner) return;
    banner.hidden = !lobby;
    if (!lobby) return;
    const seat = s.assignedPlayer;
    const host = seat === "P1";
    const waiting = waitingSeats();
    const next = drafting ? "Finish your draft."
      : host ? (waiting.length ? `Waiting for ${waiting.map((w) => `${SEAT_NAMES[w.seat]} ${w.why}`).join(", ")}.` : "Everyone is ready: press Start Online Match.")
      : "Pick your Faction, Leader and deck in your column. The host starts the match.";
    banner.style.setProperty("--lobby-color", SEAT_COLORS[seat]);
    banner.innerHTML = "";
    const who = document.createElement("div");
    who.className = "lobby-who";
    who.textContent = `You are ${SEAT_NAMES[seat]}${host ? " (host)" : ""} · Room ${s.roomCode}`;
    const what = document.createElement("div");
    what.className = "lobby-next";
    what.textContent = next;
    banner.append(who, what);
    if (noticeText) {
      const warn = document.createElement("div");
      warn.className = "lobby-notice";
      warn.textContent = noticeText;
      banner.append(warn);
    }
  }

  const style = document.createElement("style");
  style.textContent = `
    #lobbyBanner { margin: 0 0 12px; padding: 10px 14px; border-radius: 10px; border: 2px solid var(--lobby-color);
      background: color-mix(in srgb, var(--lobby-color) 16%, #15110a); color: #f3e8cc; }
    #lobbyBanner .lobby-who { font: 700 17px Georgia, serif; color: var(--lobby-color); }
    #lobbyBanner .lobby-next { margin-top: 2px; }
    #lobbyBanner .lobby-notice { margin-top: 6px; color: #ffd27a; font-weight: 600; }
    #setupScreen fieldset.lobby-mine { outline: 3px solid var(--lobby-color); outline-offset: 2px; border-radius: 10px; }
    #setupScreen fieldset.lobby-locked { opacity: .78; }
    #setupScreen fieldset.lobby-locked button, #setupScreen fieldset.lobby-locked input { pointer-events: none; }
    #setupScreen fieldset .lobby-tag { display: inline-block; margin-bottom: 6px; padding: 2px 10px; border-radius: 999px; font: 700 12px system-ui, sans-serif;
      background: var(--lobby-color); color: #111; }
  `;
  document.head.appendChild(style);

  // Room joined or left: reset what this screen has sent and applied.
  setInterval(() => {
    const s = session();
    const key = s?.active ? `${s.roomCode}:${s.assignedPlayer}` : "";
    if (key !== refreshBanner.key) { refreshBanner.key = key; applied = {}; sentKey = ""; lastStatus = null; noticeText = ""; refreshBanner(); }
  }, 1000);

  window.CornOnlineLobby = { version: VERSION, onStatus, notice, waitingSeats };
})();
