// v0.146 Performance (playtest: lag, worst in 4-player matches).
//
// A redraw was taking ~300 ms with 4 players: the tile inspector and the
// threat panel worked out every enemy Unit's movement range again for each of
// the board's tiles, several times per redraw (~8,000 searches). These results
// only change when the game changes, so they are remembered until it does.
//
// "The game changed" = anything that writes to the log (every move, attack,
// card, turn), a new turn, or a different viewer/selection. Each of those
// starts a fresh cache, so nothing stale is ever shown.
(function () {
  "use strict";

  const VERSION = "0.146.0";
  let stamp = "";
  const settings = { enabled: true }; // CornPerf.settings.enabled = false turns the cache off (for comparisons)
  let reach = new Map();
  let threat = new Map();

  function currentStamp() {
    if (typeof state === "undefined" || !state) return "";
    const enemy = typeof v069ThreatEnemyPlayer === "function" ? v069ThreatEnemyPlayer() : "";
    return [
      state.turnNumber, state.activePlayer, (state.log || []).length, (state.fullLog || []).length,
      state.units?.length || 0, enemy,
      typeof selectedUnitId !== "undefined" ? selectedUnitId : "",
      typeof selectedCardIndex !== "undefined" ? selectedCardIndex : "",
      typeof mode !== "undefined" ? mode : ""
    ].join("|");
  }
  function fresh() {
    const now = currentStamp();
    if (now !== stamp) { stamp = now; reach = new Map(); threat = new Map(); }
  }
  // Positions, AP and statuses are part of each key too, so a change the log
  // doesn't mention (a test or dev tool moving a Unit) still recomputes.
  function unitKey(unit, maxAP) {
    const s = unit.statuses ? Object.keys(unit.statuses).filter((k) => unit.statuses[k]).join(",") : "";
    return `${unit.id}@${unit.pos?.q},${unit.pos?.r}|${maxAP}|${unit.remainingAP}|${unit.move}|${s}`;
  }

  if (typeof v069ReachableTilesForPreview === "function") {
    const previous = v069ReachableTilesForPreview;
    v069ReachableTilesForPreview = function (unit, maxAP = null) {
      if (!settings.enabled || !unit || !unit.pos) return previous.apply(this, arguments);
      fresh();
      const k = unitKey(unit, maxAP);
      let hit = reach.get(k);
      if (!hit) { hit = previous.apply(this, arguments); reach.set(k, hit); }
      return hit.map((h) => ({ ...h }));
    };
  }

  if (typeof v069ThreatDataForCell === "function") {
    const previous = v069ThreatDataForCell;
    v069ThreatDataForCell = function (h) {
      if (!settings.enabled || !h) return previous.apply(this, arguments);
      fresh();
      const k = `${h.q},${h.r}|${(state.units || []).map((u) => u.alive ? `${u.id}@${u.pos?.q},${u.pos?.r}` : "").join(";")}`;
      let hit = threat.get(k);
      if (!hit) { hit = previous.apply(this, arguments); threat.set(k, hit); }
      return JSON.parse(JSON.stringify(hit));
    };
  }

  window.CornPerf = { version: VERSION, settings, clear: () => { stamp = ""; } };
})();
