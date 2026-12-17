// v0.143 Cancel button (playtest: "people get locked into spells").
//
// While a card is selected or a Spell is waiting for a source or target, a
// Cancel button (and the Escape key) backs out. Nothing is spent unless the
// Spell has already resolved on at least one target; then its remaining
// targets are given up, as before.
(function () {
  "use strict";

  const VERSION = "0.143.0";

  function busy() {
    if (typeof state === "undefined" || !state || state.winner) return false;
    return selectedCardIndex != null || !!spellProgress || selectedSpellSourceId != null || (typeof mode !== "undefined" && mode !== "unit");
  }

  function cancel() {
    if (!busy()) return false;
    const paid = !!spellProgress?.paid;
    clearSelection();
    if (typeof legalCache !== "undefined" && typeof emptyLegalCache === "function") legalCache = emptyLegalCache();
    if (typeof setMessage === "function") setMessage(paid ? "Cancelled: the Spell's remaining targets were given up." : "Cancelled. Nothing was spent.");
    render();
    return true;
  }

  function ensureButton() {
    let btn = document.getElementById("cancelActionBtn");
    if (btn) return btn;
    const end = document.getElementById("endTurnBtn");
    if (!end || !end.parentNode) return null;
    btn = document.createElement("button");
    btn.id = "cancelActionBtn";
    btn.type = "button";
    btn.textContent = "Cancel";
    btn.title = "Back out of the selected card or Spell (Esc).";
    btn.addEventListener("click", cancel);
    end.parentNode.insertBefore(btn, end);
    return btn;
  }

  const previousRender = render;
  render = function () {
    const result = previousRender.apply(this, arguments);
    const btn = ensureButton();
    if (btn) btn.hidden = !busy();
    return result;
  };

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (document.body.classList.contains("bf-rail-open")) return; // the side rail uses Escape itself
    const field = event.target?.closest?.("input, textarea, select");
    if (field) return;
    cancel();
  });

  window.CornCancelAction = { version: VERSION, cancel, busy };
})();
