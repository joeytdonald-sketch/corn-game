// v0.149.8 — every finished match's log goes to the designer's Google Drive
// (tools/match-log-collector.gs), so nobody has to remember to export it.
// One copy per match: online only the host's screen sends it. Bot simulations
// and local test copies (localhost) send nothing. A send that fails (offline)
// is kept and retried on the next visit.
(function () {
  const MATCH_LOG_URL = "https://script.google.com/macros/s/AKfycby1TKmIS838TChHzUfTo9-7Du8uMazZIlt3B4X23lGwcg2afumt7HZ4U5NAi7isg6v1/exec";
  const MATCH_LOG_TOKEN = "hvNOi4bAc850LZJVwEOwS2zr";
  const PENDING_KEY = "cornMatchUploadPending";
  const SENT_KEY = "cornMatchUploadSent";
  const sent = new Set(JSON.parse(localStorage.getItem(SENT_KEY) || "[]"));

  function enabled() {
    if (!MATCH_LOG_URL) return false;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return false;
    const sim = window.CornSim?.state;
    if ((typeof sim === "function" ? sim() : sim)?.running) return false;
    return true;
  }

  function matchId() {
    const setup = state?.matchSetup || {};
    const leaders = Object.keys(state?.players || {}).map((seat) => `${seat}:${state.players[seat].leaderId}`).join(",");
    return [setup.createdAt || "", setup.terrainSeed || "", leaders].join("|");
  }

  function shouldSend() {
    if (!state?.winner) return false;
    if (state.matchSetup?.puzzle || state.matchSetup?.spectating || window.CornSpectating) return false; // v0.167 puzzles and spectators
    const online = window.CornOnline?.session;
    if (online?.active && online.roomStarted && online.assignedPlayer !== "P1") return false;
    return true;
  }

  function post(body) {
    // text/plain keeps it a "simple" request (no CORS preflight, which Apps Script can't answer).
    return fetch(MATCH_LOG_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body });
  }

  function remember(id) {
    sent.add(id);
    localStorage.setItem(SENT_KEY, JSON.stringify([...sent].slice(-50)));
  }

  function send() {
    if (!enabled() || !shouldSend() || !window.CornMatchLog?.buildPayload) return;
    const id = matchId();
    if (sent.has(id)) return;
    remember(id);
    let body;
    try {
      body = JSON.stringify({ token: MATCH_LOG_TOKEN, matchId: id, log: window.CornMatchLog.buildPayload() });
    } catch (error) {
      console.warn("match-upload: could not build the log", error);
      return;
    }
    post(body).then(() => {
      try { if (typeof setMessage === "function") setMessage("Match recorded for balance stats."); } catch { /* optional */ }
    }).catch(() => {
      try { localStorage.setItem(PENDING_KEY, body); } catch { /* too big to keep: dropped */ }
    });
  }

  function retryPending() {
    if (!enabled()) return;
    const body = localStorage.getItem(PENDING_KEY);
    if (!body) return;
    post(body).then(() => localStorage.removeItem(PENDING_KEY)).catch(() => {});
  }

  if (typeof render === "function" && !render.__matchUpload) {
    const previousRender = render;
    render = function () {
      const result = previousRender.apply(this, arguments);
      try { if (state?.winner) send(); } catch (error) { console.warn("match-upload", error); }
      return result;
    };
    render.__matchUpload = true;
  }
  setTimeout(retryPending, 5000);
  window.CornMatchUpload = { send, enabled, matchId };
})();
