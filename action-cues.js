// v0.138 — Clearer cues for what you can and can't do.
//
// 1. Refused clicks say why. The game explains every illegal click ("not in
//    range", "has Spellveil", "not enough Mana"), but its message box is hidden
//    in the current layout, so a refused click looked like nothing happened.
//    Now, when a board or hand click changes nothing, its message shows as a
//    short notice over the board.
// 2. Choosing a spell's caster with no legal target in reach says so straight
//    away, instead of waiting for a click that can't work.
// 3. Calmer board: the pulsing yellow "can still act" ring and "N AP" label
//    over every ready unit are gone (each token already shows its AP pips).
//    Instead, your units that have nothing left to do this turn are dimmed.
(function () {
  "use strict";

  const VERSION = "0.138.0";
  const SHOW_MS = 3800;

  function installStyles() {
    if (document.getElementById("acStyles")) return;
    const style = document.createElement("style");
    style.id = "acStyles";
    style.textContent = `
      #acNotice {
        position: fixed; left: 50%; bottom: 150px; transform: translate(-50%, 8px); z-index: 4000;
        max-width: min(560px, 70vw); padding: 10px 16px 10px 14px; border-radius: 10px;
        background: rgba(24, 16, 8, .94); border: 1.5px solid #d9a441; color: #f6e7c1;
        font: 600 14px/1.35 system-ui, sans-serif; box-shadow: 0 8px 28px rgba(0, 0, 0, .45);
        opacity: 0; pointer-events: none; transition: opacity .18s ease, transform .18s ease;
      }
      #acNotice.show { opacity: 1; transform: translate(-50%, 0); }
      #acNotice::before { content: "⚠"; color: #ffb347; margin-right: 8px; }
      #boardSvg #v062ReadyLayer { display: none !important; }
      #boardSvg g.unit-token.ac-spent { filter: saturate(.35) brightness(.72); }
      #boardSvg g.unit-token.ac-spent .v067-token-ring { stroke-opacity: .45 !important; }
    `;
    document.head.appendChild(style);
  }

  let hideTimer = null;
  function notice(text) {
    if (window.CORN_TRIAL_RUN) return; // v0.153: the planning bot's trial runs show nothing
    if (!text) return;
    let el = document.getElementById("acNotice");
    if (!el) {
      el = document.createElement("div");
      el.id = "acNotice";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => el.classList.remove("show"), SHOW_MS);
  }

  // Plain information, not a reason a click was refused.
  const INFO_ONLY = /^(Board zoom|Tile \(|Selected |Viewing |Inspecting )/;

  // Record messages set during a click: a redraw can overwrite the box afterwards.
  let captured = null;
  if (typeof setMessage === "function" && !setMessage.__acWrapped) {
    const previous = setMessage;
    setMessage = function (msg) {
      if (captured && msg && !INFO_ONLY.test(String(msg))) captured.push(String(msg));
      return previous.apply(this, arguments);
    };
    setMessage.__acWrapped = true;
  }
  const snapshot = () => JSON.stringify([
    state?.log?.length,
    typeof mode !== "undefined" ? mode : null,
    typeof selectedUnitId !== "undefined" ? selectedUnitId : null,
    typeof selectedCardIndex !== "undefined" ? selectedCardIndex : null,
    typeof selectedSpellSourceId !== "undefined" ? selectedSpellSourceId : null
  ]);

  // Wrap a click handler: if the click changed nothing, show the game's reason.
  function explainRefusals(name) {
    const previous = window[name];
    if (typeof previous !== "function" || previous.__acWrapped) return;
    const wrapped = function () {
      if (captured) return previous.apply(this, arguments); // nested call: the outer one reports
      const before = snapshot();
      captured = [];
      let result;
      try {
        result = previous.apply(this, arguments);
      } finally {
        const said = captured;
        captured = null;
        if (snapshot() === before && said.length) notice(said[0]);
      }
      return result;
    };
    wrapped.__acWrapped = true;
    // Top-level function declarations are properties of window, so this replaces them.
    window[name] = wrapped;
  }

  function wrapSpellSource() {
    if (typeof chooseSpellSource !== "function" || chooseSpellSource.__acWrapped) return;
    const previous = chooseSpellSource;
    chooseSpellSource = function (cardIndex, source) {
      const result = previous.apply(this, arguments);
      try {
        const card = CARD_DB[activePlayer().hand[cardIndex]];
        const units = legalCache?.cardTargets || [];
        const tiles = legalCache?.spellTileTargets || [];
        if (card && !units.length && !tiles.length) {
          const range = spellRangeFor(card, source);
          const own = window.CornDwarves?.outOfReach?.(card); // Every Hammer at Once reaches from any Unit with Plate, not from its caster
          notice(own || `${card.name} has no legal target within range ${range} of ${source.name}. Move closer, or cast it from a Unit with more range.`);
        }
      } catch (error) { /* preview only */ }
      return result;
    };
    chooseSpellSource.__acWrapped = true;
  }

  // Dim the active player's units that can't move or attack any more this turn.
  function markSpent() {
    const board = document.getElementById("boardSvg");
    if (!board || !state?.units) return;
    const active = state.activePlayer;
    for (const token of board.querySelectorAll("g.unit-token[data-v067-unit-id]")) {
      const unit = state.units.find((u) => u.id === token.dataset.v067UnitId);
      const spent = !!unit && unit.alive && unit.owner === active && !state.winner
        && (unit.statuses?.Stun || ((unit.remainingAP || 0) <= 0 && ((unit.attacksMade || 0) > 0 || unit.expended)));
      token.classList.toggle("ac-spent", !!spent);
    }
  }

  installStyles();
  explainRefusals("onHexClick");
  explainRefusals("selectCard");
  wrapSpellSource();
  if (typeof render === "function" && !render.__acWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { markSpent(); } catch (error) { console.warn("Action cues:", error); }
      return result;
    };
    render.__acWrapped = true;
  }

  window.CornActionCues = { version: VERSION, notice };
})();
