// v0.150.2 — See where a push or pull will put a Unit before you cast it.
//
// While choosing a Spell's target, hovering a legal target plays the Spell out
// on a throwaway copy of the match and compares where every Unit ends up. Any
// Unit that would move gets a dashed arrow to a ghost ring on its new tile.
// A Unit slammed into something shows the damage ("slam −1", and "hit −1" on
// the enemy it hits), Tailwind tiles it would leave are outlined, and a Unit
// that would die is marked with a cross. This covers every forced
// move: Push, Pull, Gust, Breaker Wave, Whirlpool and the rest. Nothing on
// the real board changes.
(function () {
  "use strict";

  const NS = "http://www.w3.org/2000/svg";
  let lastKey = "";

  function clear() {
    document.getElementById("ppLayer")?.remove();
    lastKey = "";
  }

  function hexUnder(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (el.matches?.("polygon.hex[data-q][data-r]")) return { q: +el.dataset.q, r: +el.dataset.r };
    }
    return null;
  }

  function currentSpell() {
    if (typeof mode === "undefined" || mode !== "spell_target" || selectedCardIndex == null) return null;
    const cardId = state?.players?.[state.activePlayer]?.hand?.[selectedCardIndex];
    const card = CARD_DB?.[cardId];
    if (!card || card.type !== "Spell") return null;
    const source = state.units.find((u) => u.id === selectedSpellSourceId && u.alive);
    return source ? { card, cardId, source } : null;
  }

  // Resolve the Spell on a copy of the match; report Units that moved, were
  // blocked (took damage but stayed put) or died.
  function forecast(card, source, target) {
    const real = state;
    const copy = JSON.parse(JSON.stringify(real));
    const realMessage = typeof setMessage === "function" ? setMessage : null;
    const before = new Map(copy.units.map((u) => [u.id, { pos: { ...u.pos }, hp: u.health, alive: u.alive }]));
    let ok = true;
    try {
      state = copy;
      if (realMessage) setMessage = () => {};
      const t = copy.units.find((u) => u.id === target.id);
      const s = copy.units.find((u) => u.id === source.id);
      resolveSpell(card, t, 1, s);
    } catch (error) {
      ok = false;
    } finally {
      state = real;
      if (realMessage) setMessage = realMessage;
    }
    if (!ok) return [];
    const effects = JSON.stringify([card.effect, card.effects]);
    const forced = /"kind":"(push|pull|gust)/i.test(effects);
    const out = [];
    for (const u of copy.units) {
      const b = before.get(u.id);
      if (!b || !b.alive) continue;
      const moved = b.pos.q !== u.pos.q || b.pos.r !== u.pos.r;
      const died = !u.alive || u.health <= 0;
      const lost = Math.max(0, b.hp - u.health);
      if (moved || lost) out.push({ id: u.id, from: b.pos, to: { ...u.pos }, moved, died, lost, slam: forced && !moved && lost > 0 && u.id !== target.id ? "hit" : forced && !moved && u.id === target.id ? "slam" : "" });
    }
    const had = new Set((real.tailwindTiles || []).map((t) => `${t.q},${t.r},${t.owner},${t.turns}`));
    for (const t of copy.tailwindTiles || []) if (!had.has(`${t.q},${t.r},${t.owner},${t.turns}`)) out.push({ wind: true, from: t, to: t });
    return out;
  }

  function el(tag, attrs, parent) {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    parent?.appendChild(node);
    return node;
  }

  function draw(moves) {
    const board = document.getElementById("boardSvg");
    const group = board?.querySelector("#boardOrientationGroupV053") || board;
    if (!group) return;
    document.getElementById("ppLayer")?.remove();
    if (!moves.length) return;
    const layer = el("g", { id: "ppLayer", "pointer-events": "none" }, group);
    const defs = el("defs", {}, layer);
    const marker = el("marker", { id: "ppArrow", viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "5", markerHeight: "5", orient: "auto-start-reverse" }, defs);
    el("path", { d: "M0 0 L10 5 L0 10 z", fill: "#ffe27a" }, marker);
    const a0 = axialToPixel({ q: 0, r: 0 });
    const a1 = axialToPixel({ q: 1, r: 0 });
    const R = Math.hypot(a1.x - a0.x, a1.y - a0.y) * 0.42;
    for (const m of moves) {
      if (m.wind) {
        const p = axialToPixel(m.to);
        el("circle", { cx: p.x, cy: p.y, r: R * 0.8, fill: "rgba(170, 235, 255, .14)", stroke: "#bdf0ff", "stroke-width": 2, "stroke-dasharray": "3 4" }, layer);
        continue;
      }
      const from = axialToPixel(m.from);
      const to = axialToPixel(m.to);
      if (m.moved) {
        const dx = to.x - from.x, dy = to.y - from.y, len = Math.hypot(dx, dy) || 1;
        const shrink = R * 0.55;
        el("line", { x1: from.x + dx / len * shrink, y1: from.y + dy / len * shrink, x2: to.x - dx / len * shrink, y2: to.y - dy / len * shrink,
          stroke: "#ffe27a", "stroke-width": 4, "stroke-dasharray": "7 5", "stroke-linecap": "round", "marker-end": "url(#ppArrow)", opacity: ".95" }, layer);
        el("circle", { cx: to.x, cy: to.y, r: R, fill: "rgba(255, 226, 122, .18)", stroke: "#ffe27a", "stroke-width": 3, "stroke-dasharray": "5 4" }, layer);
      }
      const at = m.moved ? to : from;
      let label = "";
      if (m.slam === "slam") label = m.lost ? `slam −${m.lost}` : "blocked";
      else if (m.slam === "hit") label = `hit −${m.lost}`;
      else if (m.lost && !m.died) label = `−${m.lost}`;
      if (m.died) label = "✕ dies";
      if (label) {
        const text = el("text", { x: at.x, y: at.y - R - 6, "text-anchor": "middle", "font-size": 15, "font-weight": 800, fill: m.died ? "#ff6b6b" : "#ffe27a",
          stroke: "#140d04", "stroke-width": 4, "paint-order": "stroke", "font-family": "system-ui, sans-serif" }, layer);
        text.textContent = label;
        // Keep the label upright when the board is turned sideways.
        const turned = group.getAttribute?.("transform")?.match(/rotate\(\s*(-?[\d.]+)/);
        if (turned) text.setAttribute("transform", `rotate(${-parseFloat(turned[1])} ${at.x} ${at.y - R - 6})`);
      }
    }
  }

  document.addEventListener("mousemove", (event) => {
    const spell = currentSpell();
    if (!spell) { if (lastKey) clear(); return; }
    const hex = hexUnder(event.clientX, event.clientY);
    const target = hex && state.units.find((u) => u.alive && u.pos.q === hex.q && u.pos.r === hex.r);
    const key = target ? `${spell.cardId}|${spell.source.id}|${target.id}|${state.log.length}` : "";
    if (key === lastKey) return;
    lastKey = key;
    if (!target) { document.getElementById("ppLayer")?.remove(); return; }
    let legal = false;
    try { legal = legalSpellTargets(spell.cardId, state.activePlayer, spell.source).some((u) => u.id === target.id); } catch { /* not ready */ }
    if (!legal) { document.getElementById("ppLayer")?.remove(); return; }
    try { draw(forecast(spell.card, spell.source, target)); } catch (error) { console.warn("Push preview:", error); }
  }, { passive: true });

  // Redraws wipe the board; drop the preview with them (the next mouse move redraws it).
  if (typeof render === "function" && !render.__ppWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      lastKey = "";
      if (!currentSpell()) clear();
      return result;
    };
    render.__ppWrapped = true;
  }

  window.CornPushPreview = { forecast, draw, clear };
})();
