// v0.150.2 — Two small playtest requests.
//
// Hand pin: a button on the hand's title bar keeps the hand raised instead of
// dropping down when the pointer leaves it. Off by default (the hand drops
// down as before); the choice is kept between visits.
//
// Version check: every screen in an online room must run the same build. Before
// creating or joining a room, and every minute while not in a match, this asks
// the server which version it is serving. An older screen shows a banner with a
// Reload button, and won't create or join a room until it reloads.
(function () {
  "use strict";

  // ---------------------------------------------------------------- hand pin
  const PIN_KEY = "cornHandPinned";
  let pinned = false;
  try { pinned = localStorage.getItem(PIN_KEY) === "1"; } catch { /* private mode */ }

  function applyPin() {
    document.body.classList.toggle("bf-hand-pinned", pinned);
    const btn = document.getElementById("handPinBtn");
    if (btn) {
      btn.textContent = pinned ? "▼ Let hand drop" : "▲ Keep hand up";
      btn.setAttribute("aria-pressed", String(pinned));
      btn.title = pinned ? "The hand stays raised. Click to let it drop down when you move away." : "Keep the hand raised instead of dropping down when you move away.";
    }
  }

  function ensurePinButton() {
    const hand = document.getElementById("cg77Hand");
    if (!hand || document.getElementById("handPinBtn")) return;
    const btn = document.createElement("button");
    btn.id = "handPinBtn";
    btn.type = "button";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      pinned = !pinned;
      try { localStorage.setItem(PIN_KEY, pinned ? "1" : "0"); } catch { /* private mode */ }
      applyPin();
      if (!pinned) btn.blur();
    });
    hand.appendChild(btn);
    applyPin();
  }

  const style = document.createElement("style");
  style.textContent = `
    #handPinBtn { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); z-index: 5; padding: 3px 10px; border-radius: 999px;
      border: 1px solid rgba(240,209,130,.55); background: rgba(16,13,8,.9); color: #f1e2b6; font: 700 11px system-ui, sans-serif; cursor: pointer; }
    #handPinBtn:hover, #handPinBtn:focus-visible { border-color: #f0d182; background: rgba(40,31,14,.95); }
    #handPinBtn[aria-pressed="true"] { background: #3a2c10; border-color: #f0d182; }
    body:not(.bf-wide) #handPinBtn { display: none; }
    body.online-off-turn #boardEndTurnV072, body.online-off-turn #endTurnBtn, body.online-off-turn #v062BigEndTurn,
    body.online-off-turn #mulliganBtn, body.online-off-turn #mulliganRailBtn { display: none !important; }
    #versionBanner { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); z-index: 500; display: flex; gap: 12px; align-items: center;
      padding: 10px 16px; border-radius: 10px; border: 2px solid #ffd27a; background: #2a1d08; color: #fff3d6; font: 600 14px system-ui, sans-serif;
      box-shadow: 0 8px 30px rgba(0,0,0,.6); }
    #versionBanner button { font: 700 14px system-ui, sans-serif; padding: 6px 14px; border-radius: 8px; border: 0; background: #ffd27a; color: #1a1206; cursor: pointer; }
  `;
  document.head.appendChild(style);

  // ---------------------------------------------------------------- version check
  const mine = () => window.CORN_GAME_VERSION || "";
  let latest = null;
  let checking = null;

  async function serverVersion() {
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return mine();
    try {
      const response = await fetch(`/?vcheck=${Date.now()}`, { cache: "no-store" });
      const html = await response.text();
      const m = /<title>\s*The Corn Game v([\d.]+)\s*<\/title>/i.exec(html);
      return m ? m[1] : null;
    } catch { return null; }
  }

  function outdated() { return !!(latest && mine() && latest !== mine()); }

  function showBanner() {
    if (!outdated()) { document.getElementById("versionBanner")?.remove(); return; }
    const old = document.getElementById("versionBanner");
    if (old && old.dataset.inMatch === String(inMatch())) return;
    old?.remove();
    const banner = document.createElement("div");
    banner.id = "versionBanner";
    banner.setAttribute("role", "alert");
    banner.dataset.inMatch = String(inMatch());
    // Mid-game, everyone should finish on the version they started with.
    banner.innerHTML = inMatch()
      ? `<span>A new version (v${latest}) is out; this game is on v${mine()}. Finish this game, then everyone reload before the next one.</span>`
      : `<span>A new version (v${latest}) is out. This screen has v${mine()}. Reload so everyone in the room plays the same version.</span>`;
    const reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Reload";
    reload.addEventListener("click", () => {
      const url = new URL(location.href);
      url.searchParams.set("v", latest);
      location.replace(url.toString());
    });
    if (!inMatch()) banner.appendChild(reload);
    document.body.appendChild(banner);
  }

  function check() {
    if (!checking) {
      checking = serverVersion().then((v) => { if (v) latest = v; showBanner(); return outdated(); }).finally(() => { checking = null; });
    }
    return checking;
  }

  function inMatch() {
    const s = window.CornOnline?.session;
    return !!(s?.active && s.roomStarted);
  }

  // Stop Create Room / Join Room on an old screen. The check is quick, so the
  // click is held back once, then let through if this screen is current.
  let allowOnce = false;
  window.addEventListener("click", (event) => {
    const btn = event.target.closest?.("#v111CreateRoomBtn, #v111JoinRoomBtn");
    if (!btn) return;
    if (allowOnce) { allowOnce = false; return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    check().then((old) => {
      if (old) { reloadNow(); return; }
      allowOnce = true;
      btn.click();
    });
  }, true);

  // Re-check every minute, in a lobby or a match, so an open screen learns of a new build.
  setInterval(check, 60000);
  // v0.150.5: a screen opened from an old copy reloads itself straight away
  // (once per new build), unless it is in the middle of a game.
  function reloadNow() {
    const url = new URL(location.href);
    url.searchParams.set("v", latest || String(Date.now()));
    location.replace(url.toString());
  }
  setTimeout(() => {
    check().then((old) => {
      if (!old || inMatch()) return;
      const key = "cornReloadedFor";
      if (sessionStorage.getItem(key) === latest) return; // already tried: leave the banner up
      sessionStorage.setItem(key, latest);
      reloadNow();
    });
  }, 1500);

  // ---------------------------------------------------------------- wiring
  if (typeof render === "function" && !render.__handPinWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { ensurePinButton(); } catch (error) { console.warn("hand pin:", error); }
      return result;
    };
    render.__handPinWrapped = true;
  }
  ensurePinButton();

  window.CornVersionCheck = { check, outdated: () => outdated(), latest: () => latest };
  window.CornHandPin = { set: (on) => { pinned = !!on; applyPin(); }, get: () => pinned };
})();
