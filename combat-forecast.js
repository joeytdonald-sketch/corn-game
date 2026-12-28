// v0.128 — Combat forecast on the board.
//
// With one of your units selected, every enemy it can attack gets a small card
// above it saying what the attack does, using the same numbers combat uses
// (v065CombatForecast, Shield, Armour and the minimum-1 rule):
//   top line     "Deals 3" or "Kills (3)", plus "Shield −1" / "Armour −1" when
//                those reduce the hit
//   bottom line  "Takes 2 back", "Thorns 1", "No retaliation" or, in red,
//                "Your unit dies"
// Hovering a unit still opens the full card from board-hud.js.
(function () {
  const VERSION = "0.128.0";
  const NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs = {}, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.appendChild(node);
    return node;
  }

  function installStyles() {
    if (document.getElementById("combatForecastStyles")) return;
    const style = document.createElement("style");
    style.id = "combatForecastStyles";
    style.textContent = `
      #cfLayer { pointer-events: none; }
      #cfLayer .cf-card rect.cf-bg { fill: rgba(14, 10, 6, .94); stroke: #f0c060; stroke-width: 1.4; }
      #cfLayer .cf-card.kill rect.cf-bg { stroke: #ff7a5c; stroke-width: 2; }
      #cfLayer .cf-card.risky rect.cf-bg { stroke: #ff4b4b; stroke-width: 2; stroke-dasharray: 4 2; }
      #cfLayer text { font: 800 10.5px system-ui, sans-serif; text-anchor: middle; dominant-baseline: central; paint-order: stroke; stroke: rgba(0, 0, 0, .6); stroke-width: 2px; }
      #cfLayer .cf-deal { fill: #ffe29a; }
      #cfLayer .cf-card.kill .cf-deal { fill: #ff9a7a; }
      #cfLayer .cf-red { fill: #9fd0ff; font-weight: 700; font-size: 9px; }
      #cfLayer .cf-back { fill: #f5c79a; font-weight: 700; font-size: 9.5px; }
      #cfLayer .cf-back.safe { fill: #a8e0a0; }
      #cfLayer .cf-back.dies { fill: #ff6b6b; font-weight: 900; }
    `;
    document.head.appendChild(style);
  }

  function readBoardAngle(node) {
    let angle = 0;
    for (; node && node.tagName && node.id !== "boardSvg"; node = node.parentNode) {
      const m = /rotate\(\s*(-?[\d.]+)/.exec(node.getAttribute?.("transform") || "");
      if (m) angle += Number(m[1]);
    }
    return angle;
  }

  // The seat looking at this screen, if it is their turn.
  function viewerIsActive() {
    const online = window.CornOnline?.session;
    if (online?.active && online.roomStarted && online.assignedPlayer) return online.assignedPlayer === state.activePlayer;
    try {
      if (typeof v058BotEnabled === "function" && v058BotEnabled() && Array.isArray(v058BotSeats?.()) && v058BotSeats().includes(state.activePlayer)) return false;
    } catch { /* no bot */ }
    return true;
  }

  function forecast(attacker, target) {
    const f = v065CombatForecast(attacker, target);
    if (!f) return null;
    let shield = 0;
    let armour = 0;
    try { shield = shieldReductionDetail(target, attacker)?.amount || 0; } catch { /* none */ }
    try { armour = armourReduction(target, attacker) || 0; } catch { /* none */ }
    const raw = attackValue(attacker);
    return { ...f, shield, armour, blade: window.CornMoltenKing?.cutsThrough(attacker, target) || "", floored: raw > 0 && raw - shield - armour < Math.ceil(raw / 2) };
  }

  function lines(attacker, target, f) {
    const top = f.targetDies
      ? (f.lastWishToTarget ? `Kills (${f.damage} + Last Wish ${f.lastWishToTarget})` : `Kills (${f.damage})`)
      : `Deals ${f.damage}${f.floored ? " (half gets through)" : ""}${f.targetHeals ? ", it grows a Head" : ""}`;
    if (f.worn) return wornLines(f); // v0.197: Skidbladnir takes half of what his wearer takes
    const cuts = [];
    if (f.strikes === 2) cuts.push("hits twice");
    if (f.blade) cuts.push(`Through ${f.blade}`); // v0.205: Karzul's Molten Blade
    if (f.shield) cuts.push(`Shield −${f.shield}`);
    if (f.armour) cuts.push(`Armour −${f.armour}`);
    let back;
    let backClass = "cf-back";
    if (f.attackerDies) { back = "Your unit dies"; backClass += " dies"; }
    else if (f.attackerDamageTaken > 0) {
      const parts = [];
      if (f.retaliation) parts.push(`Takes ${f.retaliation} back`);
      if (f.thorns) parts.push(`Thorns ${f.thorns}`);
      if (f.lastWishToAttacker) parts.push(`Last Wish ${f.lastWishToAttacker}`);
      back = parts.join(" · ");
    } else {
      back = f.targetDies ? "No retaliation" : "Takes 0 back";
      backClass += " safe";
    }
    if (f.wornBack && !f.attackerDies) back = f.wornBack.dies ? `${f.wornBack.name} dies` : `${back} (Leader ${f.wornBack.share})`;
    return { top, cuts: cuts.join(" · "), back, backClass };
  }

  function wornLines(f) {
    const { name, lead, share, dies } = f.worn;
    const top = f.targetDies ? `Kills ${lead}` : dies ? `Kills ${name}` : `Deals ${f.damage} to ${name}`;
    const cuts = [f.targetDies ? "" : `${lead} takes ${share}`, f.strikes === 2 ? "hits twice" : ""].filter(Boolean).join(" · ");
    const back = f.attackerDies ? "Your unit dies" : f.attackerDamageTaken > 0 ? `Takes ${f.attackerDamageTaken} back` : dies || f.targetDies ? "No retaliation" : "Takes 0 back";
    return { top, cuts, back, backClass: `cf-back${f.attackerDies ? " dies" : f.attackerDamageTaken > 0 ? "" : " safe"}` };
  }

  function draw(layer) {
    layer.replaceChildren();
    if (typeof selectedUnit !== "function" || typeof v065CombatForecast !== "function") return;
    const attacker = selectedUnit();
    if (!attacker || !attacker.alive || attacker.owner !== state.activePlayer || !viewerIsActive()) return;
    if (typeof mode !== "undefined" && mode !== "unit") return;
    const targets = (typeof legalCache !== "undefined" && Array.isArray(legalCache?.attacks)) ? legalCache.attacks : [];
    if (!targets.length) return;
    const angle = readBoardAngle(layer.parentNode);
    const rad = (-angle * Math.PI) / 180;
    const up = { x: Math.sin(rad), y: -Math.cos(rad) }; // screen-up in board units
    for (const target of targets) {
      if (!target?.alive) continue;
      let f;
      try { f = forecast(attacker, target); } catch { f = null; }
      if (!f) continue;
      const text = lines(attacker, target, f);
      const c = axialToPixel(target.pos);
      const lift = HEX_SIZE * 1.12 + (text.cuts ? 6 : 0);
      const x = c.x + up.x * lift;
      const y = c.y + up.y * lift;
      const rows = text.cuts ? 3 : 2;
      const h = rows * 12 + 6;
      const width = Math.max(78, Math.max(text.top.length, text.back.length, text.cuts.length * 0.85) * 6.2 + 14);
      const card = el("g", {
        class: `cf-card${f.targetDies ? " kill" : ""}${f.attackerDies ? " risky" : ""}`,
        transform: `rotate(${(-angle).toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`,
        "data-cf-target": target.id
      }, layer);
      el("rect", { class: "cf-bg", x: x - width / 2, y: y - h / 2, width, height: h, rx: 7 }, card);
      let row = y - h / 2 + 3 + 6;
      el("text", { class: "cf-deal", x, y: row }, card).textContent = text.top;
      if (text.cuts) { row += 12; el("text", { class: "cf-red", x, y: row }, card).textContent = text.cuts; }
      row += 12;
      el("text", { class: text.backClass, x, y: row }, card).textContent = text.back;
    }
  }

  function decorate() {
    try {
      const board = document.getElementById("boardSvg");
      if (!board || !state?.units) return;
      installStyles();
      board.querySelector("#cfLayer")?.remove();
      const place = () => {
        const parent = board.querySelector("#boardOrientationGroupV053") || board;
        let layer = board.querySelector("#cfLayer");
        if (!layer) layer = el("g", { id: "cfLayer" });
        parent.appendChild(layer); // on top of everything on the board
        draw(layer);
      };
      place();
      // The board's contents are moved into a rotated group after drawing:
      // place again once that has happened so the cards sit on top, upright.
      queueMicrotask(place);
    } catch (error) {
      console.warn("Combat forecast:", error);
    }
  }

  if (typeof renderBoard === "function" && !renderBoard.__cfWrapped) {
    const previous = renderBoard;
    renderBoard = function () {
      const result = previous.apply(this, arguments);
      decorate();
      return result;
    };
    renderBoard.__cfWrapped = true;
  }

  window.CornCombatForecast = { version: VERSION, forecast, redraw: decorate };
})();
