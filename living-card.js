// v0.184.3: living cards, the rarity frames from tests/rarity.html in the game itself.
// First use: the deckbuilder shows your Leader as a Legendary card that plays through their poses
// (portrait, wind-up, strike, cast), with the faction's own frame, motes and a tilt toward the pointer.
// CornLivingCard.leader(id) gives the card's HTML; cards start themselves when they reach the page and
// stop when they leave it. Nothing moves for players who turn motion off.
(() => {
  "use strict";
  const VERSION = "0.216.1";
  const A = "assets/art/";
  const FAC = {
    Humanum: { c: "#e7c76a", mote: "spark" }, Nereids: { c: "#5fd6e0", mote: "bubble" }, Elphin: { c: "#8fe36a", mote: "leaf" },
    Sylphs: { c: "#a9c8ff", mote: "spark" }, Daemons: { c: "#ff6a3a", mote: "ember" }, Duneborn: { c: "#e8b864", mote: "sand" }, Dwarves: { c: "#e0935a", mote: "ember" }
  };
  const POSED = new Set(["humanum_darius", "humanum_seraphine", "elphin_oakheart", "elphin_nyxa", "nereid_leader", "nereid_ondine",
    "daemon_malgrith", "daemon_karzul", "sylph_zephyra", "sylph_voltaris", "dune_sehkara", "dune_yusef", "dwarf_motsognir", "dwarf_magda", "dwarf_skidbladnir"]);
  const REDONE = { elphin_nyxa_attack: "210", elphin_nyxa_windup: "210", humanum_darius_attack: "210", humanum_darius_windup: "210", elphin_oakheart_cast: "183",
    dwarf_magda_windup: "216", dwarf_magda_attack: "216", dwarf_magda_cast: "216" };
  const pose = (id, k) => `${A}leaders/poses/${id}_${k}.webp${REDONE[`${id}_${k}`] ? `?v=${REDONE[`${id}_${k}`]}` : ""}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  const METAL = {
    Humanum: ["#fff1b8", "#c9a13b", "#6b4c12"], Nereids: ["#d6fbff", "#4fb3c8", "#14505e"], Elphin: ["#e9ffd8", "#6fae4e", "#24461a"],
    Daemons: ["#ffd2c2", "#b8442c", "#4a120a"], Sylphs: ["#f1ebff", "#9c8ae0", "#3b2f70"], Duneborn: ["#ffe9c0", "#c98b3a", "#5a3610"], Dwarves: ["#ffe2c8", "#b8693a", "#4a2614"]
  };
  // The six faction marks, as on the board's stone tablet (ui-stone.js), in a -1..1 box.
  function marks(f, col) {
    const P = (pts, close) => `<path d="M${pts.map((p) => p.join(",")).join(" L")}${close ? "Z" : ""}"/>`;
    if (f === "Humanum") return P([[-0.55, 0.3], [-0.62, -0.32], [-0.3, -0.02], [0, -0.5], [0.3, -0.02], [0.62, -0.32], [0.55, 0.3]], 1) + P([[-0.55, 0.45], [0.55, 0.45]]) + [[-0.62, -0.42], [0, -0.6], [0.62, -0.42]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".08" fill="${col}" stroke="none"/>`).join("");
    if (f === "Nereids") return [-0.32, 0, 0.32].map((yy) => P(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [(-0.62 + t * 1.24).toFixed(3), (yy + Math.sin(t * Math.PI * 4) * 0.1).toFixed(3)]; }))).join("");
    if (f === "Elphin") return [[0, -0.3], [-0.27, 0.04], [0.27, 0.04]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".22"/>`).join("") + P([[0, 0.05], [0, 0.55]]) + P([[-0.18, 0.58], [0.18, 0.58]]);
    if (f === "Daemons") return P([[0, -0.62], [0.44, 0], [0, 0.62], [-0.44, 0]], 1) + `<path d="M0,-.28 L.2,0 L0,.28 L-.2,0Z" fill="${col}" stroke="none"/>`;
    if (f === "Sylphs") return P([[0.22, -0.6], [-0.3, -0.12], [0.3, 0.12], [-0.22, 0.6]]);
    if (f === "Duneborn") return P([[-0.45, -0.5], [-0.45, 0.5], [0.45, -0.5], [0.45, 0.5], [-0.45, -0.5]]);
    if (f === "Dwarves") return P([[-0.62, -0.3], [0.5, -0.3], [0.62, -0.12], [0.2, 0.02], [0.2, 0.22], [0.42, 0.45], [-0.42, 0.45], [-0.2, 0.22], [-0.2, 0.02], [-0.45, -0.06]], 1);
    return "";
  }

  // ---------- faction ornaments for the Fabled and Legendary frames ----------
  // Each returns SVG strings in the 210 x 300 grid, drawn for the top-left corner / left side (the frame mirrors them):
  // plate (the corner piece itself, all four corners), corner (the big ornament, top corners only, kept clear of the name),
  // cornerSmall (a small touch in all four), side (the piece at the middle of each side), crest (top centre, Fabled),
  // wings (either side of the Legendary medallion), bottom (bottom centre).
  const qpt = (p0, p1, p2, t) => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const qang = (p0, p1, p2, t) => { const dx = 2 * (1 - t) * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]), dy = 2 * (1 - t) * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]); return Math.atan2(dy, dx) * 180 / Math.PI; };
  // leaves along a curve, alternating sides; kind "laurel" (slim) or "leaf" (broad, pointed)
  function leavesAlong(p0, p1, p2, n, len, wid, fill, stroke, kind) {
    let out = `<path d="M${p0} Q${p1} ${p2}" fill="none" stroke="${fill}" stroke-width="2.2" stroke-linecap="round"/>`;
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), [x, y] = qpt(p0, p1, p2, t), a = qang(p0, p1, p2, t) + (i % 2 ? -40 : 40);
      const shape = kind === "leaf"
        ? `M0,0 C${len * .3},${-wid} ${len * .7},${-wid} ${len},0 C${len * .7},${wid} ${len * .3},${wid} 0,0 Z M0,0 L${len * .85},0`
        : `M0,0 Q${len / 2},${-wid} ${len},0 Q${len / 2},${wid} 0,0 Z`;
      out += `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})" d="${shape}" fill="${fill}" stroke="${stroke}" stroke-width=".5"/>`;
    }
    return out;
  }
  function ORN(f, M, D, G, big) {
    const k = big ? 1.18 : 1, sw = big ? 1 : .9;
    const plate = `<path d="M3,${48 * k} L3,15 Q3,3 15,3 L${48 * k},3 L${48 * k},10 L18,10 Q10,10 10,18 L10,${48 * k} Z" fill="${M}" stroke="${D}" stroke-width="${sw}"/>`;
    const gem = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r + 1.4}" fill="${D}"/><circle class="gemglow" cx="${x}" cy="${y}" r="${r}" fill="${G}"/>`;
    const S = (g) => `<g transform="scale(${k})">${g}</g>`;
    if (f === "Humanum") return {
      // laurels and a crown; heater shields on the sides
      plate, corner: S(leavesAlong([14, 74], [16, 16], [74, 14], 8, 13, 4, M, D, "laurel")),
      cornerSmall: `<path d="M12,12 L20,12 L20,18 Q16,23 12,18 Z" fill="${M}" stroke="${D}" stroke-width=".7"/>`,
      side: `<path d="M1,140 L13,140 L13,151 Q7,160 1,151 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M7,142 L7,155 M3,147 L11,147" stroke="${D}" stroke-width="1"/>`,
      crest: `<path d="M84,16 L84,3 L92,10 L98,-1 L105,9 L112,-1 L118,10 L126,3 L126,16 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>${gem(105, 12, 3.2)}${gem(91, 13, 1.6)}${gem(119, 13, 1.6)}`,
      wings: `${leavesAlong([90, 10], [76, 1], [54, 6], 5, 11, 3.4, M, D, "laurel")}${leavesAlong([120, 10], [134, 1], [156, 6], 5, 11, 3.4, M, D, "laurel")}`,
      bottom: `<path d="M86,297 Q105,282 124,297" fill="none" stroke="${M}" stroke-width="3"/>${leavesAlong([92, 296], [105, 288], [118, 296], 3, 6, 2, M, D, "laurel")}`
    };
    if (f === "Nereids") return {
      // breaking waves, pearls and a scallop shell; a trident head below
      plate, corner: S(`<path d="M10,66 C8,36 32,32 34,48 C35,58 22,60 22,50 C22,44 28,44 28,48" fill="none" stroke="${M}" stroke-width="3" stroke-linecap="round"/>
        <path d="M66,10 C36,8 32,32 48,34 C58,35 60,22 50,22 C44,22 44,28 48,28" fill="none" stroke="${M}" stroke-width="3" stroke-linecap="round"/>
        <circle cx="30" cy="30" r="3" fill="#f4fbff" stroke="${D}" stroke-width=".6"/><circle cx="38" cy="24" r="2" fill="#f4fbff"/><circle cx="24" cy="38" r="2" fill="#f4fbff"/>`),
      cornerSmall: `<circle cx="16" cy="16" r="2.4" fill="#f4fbff" stroke="${D}" stroke-width=".6"/>`,
      side: `<path d="M2,136 C12,140 12,160 2,164" fill="${M}" stroke="${D}" stroke-width=".9"/><circle cx="6" cy="150" r="2.6" fill="#f4fbff" stroke="${D}" stroke-width=".5"/>`,
      crest: `<path d="M83,4 A22,18 0 0 0 127,4 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>${[-60, -30, 0, 30, 60].map((a) => `<line x1="105" y1="4" x2="${(105 + Math.sin(a * Math.PI / 180) * 20).toFixed(1)}" y2="${(4 + Math.cos(a * Math.PI / 180) * 16).toFixed(1)}" stroke="${D}" stroke-width="1"/>`).join("")}${gem(105, 6, 2.6)}`,
      wings: `<path d="M90,8 C76,0 64,12 54,6 C62,16 76,10 88,16" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M120,8 C134,0 146,12 156,6 C148,16 134,10 122,16" fill="${M}" stroke="${D}" stroke-width=".9"/>`,
      bottom: `<g transform="translate(105 300) scale(.72) translate(-105 -300)"><path d="M95,299 L95,288 M105,300 L105,283 M115,299 L115,288 M95,292 Q105,296 115,292" fill="none" stroke="${M}" stroke-width="2.4" stroke-linecap="round"/><path d="M92,288 L95,283 L98,288 M102,283 L105,277 L108,283 M112,288 L115,283 L118,288" fill="${M}" stroke="${D}" stroke-width=".6"/></g>`
    };
    if (f === "Elphin") return {
      // climbing vines with broad leaves and a curled tendril; a great leaf crest; berries
      plate, corner: S(`${leavesAlong([10, 76], [12, 14], [76, 10], 6, 12, 4.5, M, D, "leaf")}<path d="M28,22 C20,18 18,28 24,30 C28,31 29,26 26,25" fill="none" stroke="${M}" stroke-width="1.6" stroke-linecap="round"/>`),
      cornerSmall: `<circle cx="17" cy="15" r="2" fill="${G}"/><circle cx="14" cy="19" r="2" fill="${G}"/>`,
      side: `<path d="M2,136 C14,142 14,158 2,164 C6,152 6,148 2,136 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M3,140 Q8,150 3,160" fill="none" stroke="${D}" stroke-width=".8"/>`,
      crest: `<path d="M105,-4 C122,4 122,20 105,26 C88,20 88,4 105,-4 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M105,-2 L105,24 M105,6 L99,2 M105,6 L111,2 M105,13 L98,9 M105,13 L112,9 M105,20 L100,17 M105,20 L110,17" stroke="${D}" stroke-width=".8" fill="none"/>`,
      wings: `${leavesAlong([90, 12], [74, 0], [54, 8], 4, 11, 4, M, D, "leaf")}${leavesAlong([120, 12], [136, 0], [156, 8], 4, 11, 4, M, D, "leaf")}`,
      bottom: `${leavesAlong([86, 297], [105, 284], [124, 297], 4, 8, 3, M, D, "leaf")}`
    };
    if (f === "Daemons") return {
      // curling horns from the corners, thorns along them, a flame crest, spikes on the sides
      plate, corner: S(`<path d="M4,78 C4,34 22,12 68,4 C58,10 50,12 44,16 C26,26 16,44 14,78 Z" fill="${M}" stroke="${D}" stroke-width="1"/>
        ${[[12, 60], [16, 42], [26, 28], [42, 17]].map(([x, y]) => `<path d="M${x},${y} l7,-1 l-4,6 Z" fill="${M}" stroke="${D}" stroke-width=".6"/>`).join("")}`),
      cornerSmall: `<path d="M10,10 L22,14 L14,22 Z" fill="${M}" stroke="${D}" stroke-width=".7"/>`,
      side: `<path d="M1,140 L17,150 L1,160 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M1,145 L9,150 L1,155" fill="${G}"/>`,
      crest: `<path d="M105,-8 C111,2 118,4 116,14 C120,10 123,16 121,22 L89,22 C87,16 90,10 94,14 C92,4 99,2 105,-8 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M105,2 C108,8 111,10 110,16 L100,16 C99,10 102,8 105,2 Z" fill="${G}"/>`,
      wings: `<path d="M90,10 C74,10 62,0 50,-2 C60,8 70,16 90,18 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M120,10 C136,10 148,0 160,-2 C150,8 140,16 120,18 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>`,
      bottom: `<path d="M88,298 L96,286 L100,294 L105,280 L110,294 L114,286 L122,298 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>`
    };
    if (f === "Sylphs") return {
      // fanned feathers, a spread pair of wings round the crest, lightning on the sides
      plate, corner: S([18, 45, 72].map((a) => `<g transform="translate(8 8) rotate(${a})"><path d="M0,0 C10,-6 44,-5 58,0 C44,5 10,6 0,0 Z" fill="${M}" stroke="${D}" stroke-width=".7"/>
        <path d="M4,0 L54,0 ${[14, 24, 34, 44].map((x) => `M${x},0 L${x + 6},-3.5 M${x},0 L${x + 6},3.5`).join(" ")}" stroke="${D}" stroke-width=".6" fill="none"/></g>`).join("")),
      cornerSmall: `<path d="M12,12 C18,10 26,12 30,14 C24,15 18,15 12,12 Z" fill="${M}" stroke="${D}" stroke-width=".5"/>`,
      side: `<path d="M10,134 L3,148 L10,150 L2,166 L14,146 L7,144 L14,134 Z" fill="${M}" stroke="${D}" stroke-width=".8"/>`,
      crest: `<path d="M105,14 C96,4 84,2 74,4 C84,8 92,10 100,16 Z M105,14 C114,4 126,2 136,4 C126,8 118,10 110,16 Z" fill="${M}" stroke="${D}" stroke-width=".8"/>${gem(105, 12, 3)}`,
      wings: [-1, 1].map((sg) => [0, 1, 2].map((i) => `<path transform="translate(${105 + sg * 13} ${10 + i * 3}) scale(${sg} 1) rotate(${-10 + i * 12})" d="M0,0 C12,-6 34,-6 46,-2 C34,3 12,5 0,0 Z" fill="${M}" stroke="${D}" stroke-width=".7"/>`).join("")).join(""),
      bottom: `<path d="M84,296 C94,288 100,290 105,284 C110,290 116,288 126,296" fill="none" stroke="${M}" stroke-width="2.6" stroke-linecap="round"/>`
    };
    // Duneborn: stepped stone corners, a sun disc with rays, a sand-eye on the sides
    return {
      plate: `<path d="M3,${60 * k} L3,3 L${60 * k},3 L${60 * k},10 L${48 * k},10 L${48 * k},16 L${36 * k},16 L${36 * k},22 L22,22 L22,${36 * k} L16,${36 * k} L16,${48 * k} L10,${48 * k} L10,${60 * k} Z" fill="${M}" stroke="${D}" stroke-width="${sw}"/>`,
      corner: S(`<path d="M28,28 L44,28 L28,44 Z" fill="${M}" stroke="${D}" stroke-width=".8"/><path d="M31,31 L38,31 L31,38 Z" fill="${G}"/>`),
      cornerSmall: `<rect x="12" y="12" width="5" height="5" fill="${D}"/>`,
      side: `<path d="M1,140 L13,150 L1,160 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><ellipse cx="6" cy="150" rx="3" ry="1.8" fill="${G}"/>`,
      crest: `${Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return `<line x1="${(105 - Math.cos(a) * 11).toFixed(1)}" y1="${(8 + Math.sin(a) * 11).toFixed(1)}" x2="${(105 - Math.cos(a) * 21).toFixed(1)}" y2="${(8 + Math.sin(a) * 21).toFixed(1)}" stroke="${M}" stroke-width="2.2" stroke-linecap="round"/>`; }).join("")}<circle cx="105" cy="8" r="10" fill="${M}" stroke="${D}" stroke-width=".9"/>${gem(105, 8, 4)}`,
      wings: `<path d="M90,4 L56,4 L56,9 L66,9 L66,14 L80,14 L80,19 L90,19 Z" fill="${M}" stroke="${D}" stroke-width=".9"/><path d="M120,4 L154,4 L154,9 L144,9 L144,14 L130,14 L130,19 L120,19 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>`,
      bottom: `<path d="M84,298 L84,292 L92,292 L92,286 L100,286 L100,280 L110,280 L110,286 L118,286 L118,292 L126,292 L126,298 Z" fill="${M}" stroke="${D}" stroke-width=".9"/>${gem(105, 288, 2.6)}`
    };
  }

  let fid = 0;
  // Put one corner's ornament in all four corners.
  const corners = (g) => [
    "", "translate(210 0) scale(-1 1)", "translate(0 300) scale(1 -1)", "translate(210 300) scale(-1 -1)"
  ].map((t) => `<g transform="${t}">${g}</g>`).join("");
  const tops = (g) => [ "", "translate(210 0) scale(-1 1)" ].map((t) => `<g transform="${t}">${g}</g>`).join("");
  const sides = (g) => `<g>${g}</g><g transform="translate(210 0) scale(-1 1)">${g}</g>`;
  function frameSVG(rarity, faction) {
    const id = `f${++fid}`, m = METAL[faction] || METAL.Humanum, c = (FAC[faction] || FAC.Humanum).c;
    const defs = (stops) => `<linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1">${stops.map(([o, col]) => `<stop offset="${o}" stop-color="${col}"/>`).join("")}</linearGradient>`;
    const M = `url(#${id}m)`;
    let body = "", d = "";

    if (rarity === "common") {
      // Plain bronze: one band, a dark bevel inside, a rivet in each corner.
      d = defs([[0, "#b89260"], [.45, "#6e522a"], [1, "#9a7746"]]);
      body = `<rect x="3" y="3" width="204" height="294" rx="11" fill="none" stroke="${M}" stroke-width="6"/>
        <rect x="6.5" y="6.5" width="197" height="287" rx="8" fill="none" stroke="#1d1408" stroke-width="1.2"/>
        ${corners(`<circle cx="11" cy="11" r="3.2" fill="#c9a470" stroke="#3a2a12" stroke-width="1"/><circle cx="10.2" cy="10.2" r="1" fill="#f3dcb0"/>`)}
        <path d="M99,3 L105,9 L111,3" fill="#7a5c30" stroke="#2a1d0c" stroke-width="1"/>`;
    } else if (rarity === "renowned") {
      // Silver: a double band, notched corner brackets, a diamond top and bottom, engraved ticks down the sides.
      d = defs([[0, "#f4f6fa"], [.3, "#8c95a3"], [.5, "#e6e9ef"], [.72, "#79818e"], [1, "#dfe3ea"]]);
      body = `<rect x="3" y="3" width="204" height="294" rx="11" fill="none" stroke="${M}" stroke-width="5"/>
        <rect x="10" y="10" width="190" height="280" rx="6" fill="none" stroke="${M}" stroke-width="1.2" opacity=".85"/>
        ${corners(`<path d="M4,40 L4,12 Q4,4 12,4 L40,4 L40,9 L13,9 Q9,9 9,13 L9,40 Z" fill="${M}" stroke="#3b414b" stroke-width=".8"/>
          <path d="M14,14 L24,14 L14,24 Z" fill="${M}" stroke="#3b414b" stroke-width=".6"/>`)}
        ${sides(Array.from({ length: 13 }, (_, i) => `<line x1="5" y1="${66 + i * 14}" x2="8" y2="${66 + i * 14}" stroke="#4a515c" stroke-width="1.1"/>`).join(""))}
        <path d="M105,-1 L112,6 L105,13 L98,6 Z" fill="${M}" stroke="#3b414b" stroke-width=".9"/><circle cx="105" cy="6" r="2" fill="#ffffff"/>
        <path d="M105,287 L112,294 L105,301 L98,294 Z" fill="${M}" stroke="#3b414b" stroke-width=".9"/>`;
    } else if (rarity === "fabled") {
      // Gold: a heavy bevelled band with the faction's own ornaments (corners, crest, side pieces) and a gem in the crest.
      d = defs([[0, "#fff0b8"], [.25, "#b98a2c"], [.5, "#ffe08a"], [.75, "#8a6119"], [1, "#f7d77a"]]);
      const o = ORN(faction, M, "#4a320a", "#ffe27a", false);
      body = `<rect x="4" y="4" width="202" height="292" rx="12" fill="none" stroke="${M}" stroke-width="8"/>
        <rect x="9" y="9" width="192" height="282" rx="8" fill="none" stroke="#4a320a" stroke-width="1.4"/>
        <rect x="11.5" y="11.5" width="187" height="277" rx="6" fill="none" stroke="#ffe8a0" stroke-width=".7" opacity=".7"/>
        ${corners(o.plate)}${tops(o.corner)}${corners(o.cornerSmall)}${sides(o.side)}${o.crest}${o.bottom}`;
    } else {
      // Legendary: the faction's own metal, the faction's ornaments larger and jewelled, a crest medallion with the
      // faction emblem, runes down the sides that glow in turn, and a light running round the frame.
      d = defs([[0, m[0]], [.22, "#c8952e"], [.45, m[1]], [.6, "#ffe08a"], [.8, m[2]], [1, m[0]]]) +
        `<radialGradient id="${id}g"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${m[2]}"/></radialGradient>
         <filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.6"/></filter>`;
      const G = `url(#${id}g)`;
      const o = ORN(faction, M, m[2], G, true);
      const runes = ["M0,-4 L0,4 M-2,-2 L2,2", "M-2,-4 L2,0 L-2,4", "M0,-4 L0,4 M-2,-4 L2,-4", "M-2,4 L0,-4 L2,4", "M-2,-3 L2,-3 L-2,3 L2,3", "M0,-4 L0,4 M0,0 L2,-2"];
      body = `<rect x="5" y="5" width="200" height="290" rx="12" fill="none" stroke="${M}" stroke-width="10"/>
        <rect x="11" y="11" width="188" height="278" rx="7" fill="none" stroke="${m[2]}" stroke-width="1.6"/>
        <rect x="13" y="13" width="184" height="274" rx="6" fill="none" stroke="${c}" stroke-width="1.4" opacity=".9"/>
        <rect class="run" x="5" y="5" width="200" height="290" rx="12" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="46 954" opacity=".75" filter="url(#${id}b)"/>
        ${corners(o.plate)}${tops(o.corner)}${corners(o.cornerSmall)}
        ${corners(`<circle cx="15" cy="15" r="6.4" fill="${m[2]}" stroke="${M}" stroke-width="1.5"/><circle class="gemglow" cx="15" cy="15" r="4.6" fill="${G}"/><circle cx="13.4" cy="13.4" r="1.4" fill="#fff"/>`)}
        ${sides(runes.map((r, i) => `<path class="rune" style="animation-delay:${(i * .45).toFixed(2)}s" transform="translate(5.5 ${86 + i * 25})" d="${r}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>`).join(""))}
        ${sides(o.side)}${o.wings}
        <circle cx="105" cy="14" r="14" fill="${m[2]}" stroke="${M}" stroke-width="3.2"/>
        <circle cx="105" cy="14" r="10.3" fill="none" stroke="${c}" stroke-width=".8" opacity=".8"/>
        <g transform="translate(105 14) scale(7.8)" fill="none" stroke="${c}" stroke-width=".13" stroke-linecap="round" stroke-linejoin="round" class="gemglow">${marks(faction, c)}</g>
        ${o.bottom}`;
    }
    return `<svg class="frame" viewBox="0 0 210 300" preserveAspectRatio="none" aria-hidden="true"><defs>${d}</defs>${body}</svg>`;
  }

  // ---- the card -----------------------------------------------------------------------------------
  const STAGES = [
    // [layer, hold ms, drift] — the portrait rests, the wind-up draws back, the strike pushes in, the cast rises.
    ["base", 3200, [{ transform: "scale(1.01)" }, { transform: "scale(1.05) translate(-.8%, 0)" }]],
    ["windup", 1500, [{ transform: "scale(1.04) translate(0, 0)" }, { transform: "scale(1.03) translate(1.8%, 0)" }]],
    ["attack", 1900, [{ transform: "scale(1.03) translate(1.6%, 0)" }, { transform: "scale(1.08) translate(-2.2%, 0)" }]],
    ["cast", 2100, [{ transform: "scale(1.03) translate(0, 1.2%)" }, { transform: "scale(1.06) translate(0, 0)" }]]
  ];
  function card({ rarity, name, kind, art, faction, id }) {
    const f = FAC[faction] || FAC.Humanum;
    const living = rarity === "fabled" || rarity === "legendary";
    // v0.189.5: a Legendary card's painting loops (leader-video.js), fading in over the still once it plays.
    const loop = id && rarity === "legendary" ? window.CornLeaderVideo?.card?.(id) || "" : "";
    return `<div class="lc-card ${rarity}" style="--c:${f.c}" data-mote="${f.mote}"${living ? " data-lc-live" : ""}>
      ${art}${loop ? `<video class="lc-loop" muted loop playsinline preload="auto" src="${esc(loop)}"></video>` : ""}${rarity === "fabled" ? '<div class="fx"></div>' : ""}${rarity !== "common" ? '<div class="sheen"></div>' : ""}${living ? "<canvas></canvas>" : ""}
      ${frameSVG(rarity, faction)}${name || kind ? `<div class="name"><small>${esc(kind)}</small>${esc(name)}</div>` : ""}</div>`;
  }
  // v0.189.7: a player can hold their Leader's card on one pose (click its dot); remembered per Leader.
  const POSE_NAME = { base: "Portrait", windup: "Wind-up", attack: "Strike", cast: "Cast" };
  const HOLD_KEY = "cornLeaderPoseHold";
  const holds = () => { try { return JSON.parse(localStorage.getItem(HOLD_KEY) || "{}"); } catch { return {}; } };
  const setHold = (id, i) => { try { const h = holds(); if (i == null) delete h[id]; else h[id] = i; localStorage.setItem(HOLD_KEY, JSON.stringify(h)); } catch {} };
  function leader(id, painting) {
    const ld = window.LEADER_DB?.[id] || {};
    const base = painting || window.CornArtLookup?.painting?.(id, ld) || `${A}leaders/${id}.webp`;
    const stages = POSED.has(id) ? STAGES : STAGES.slice(0, 1);
    // v0.188.4 test (leader-video.js): a stage with an Animate clip plays it over its still.
    const clip = (k) => window.CornLeaderVideo?.src?.(id, k === "base" ? "portrait" : k) || "";
    const vid = (k) => (clip(k) ? `<video data-k="${k}" muted playsinline preload="auto"${k === "base" ? " loop" : ""} src="${esc(clip(k))}"></video>` : "");
    // v0.210: Nyx'a's strike clip starts at full draw, so her drawn bow is the still under it.
    const still = (k) => (k === "base" ? base : pose(id, k === "attack" && id === "elphin_nyxa" && clip(k) ? "windup" : k));
    const art = `<div class="layers">${stages.map(([k], i) => `<img data-k="${k}" class="${i ? "" : "on"}" src="${esc(still(k))}" alt="">${vid(k)}`).join("")}<div class="vig"></div></div>
      ${stages.length > 1 ? `<div class="pips" data-lc-leader="${esc(id)}">${stages.map(([k], i) => `<i class="${i ? "" : "on"}" title="${esc(POSE_NAME[k] || k)}: click to hold this pose (click again to let it cycle)"></i>`).join("")}</div>` : ""}`;
    return card({ rarity: "legendary", name: ld.name || id, kind: `${ld.faction || ""} Leader`, art, faction: ld.faction });
  }

  // ---- making cards live ---------------------------------------------------------------------------
  // Only the system's reduce-motion setting stops them (the game's "Movement animation" is about units on the board).
  const reduce = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const live = new Set();
  function mount(el) {
    if (el.__lc) return;
    const c = el.__lc = { el, imgs: [...el.querySelectorAll(".layers img")], pips: [...el.querySelectorAll(".pips i")], stage: 0, next: performance.now() + 900, anim: null, motes: null };
    const pipBox = el.querySelector(".pips[data-lc-leader]");
    if (pipBox) {
      const id = pipBox.dataset.lcLeader, held = holds()[id];
      if (Number.isInteger(held) && held < c.imgs.length) { c.hold = held; requestAnimationFrame(() => show(c, held)); }
      c.pips.forEach((p, j) => p.addEventListener("click", (e) => {
        e.stopPropagation();
        c.hold = c.hold === j ? null : j;
        setHold(id, c.hold);
        show(c, j);
        c.next = performance.now() + STAGES[j][1];
      }));
    }
    const v0 = el.querySelector('.layers video[data-k="base"]');
    if (v0 && !reduce()) v0.play?.().then(() => v0.classList.add("on")).catch(() => v0.remove());
    const lp = el.querySelector("video.lc-loop");
    if (lp) { if (reduce()) lp.remove(); else lp.play?.().then(() => lp.classList.add("on")).catch(() => lp.remove()); }
    const cv = el.querySelector("canvas");
    if (cv) {
      const W = el.clientWidth || 210, H = el.clientHeight || 300, kind = el.dataset.mote;
      cv.width = W; cv.height = H;
      const n = kind === "bubble" ? 14 : kind === "sand" ? 30 : 22;
      c.motes = { g: cv.getContext("2d"), W, H, kind, col: getComputedStyle(el).getPropertyValue("--c").trim(),
        ps: Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, v: .25 + Math.random() * .6, r: 1 + Math.random() * (kind === "bubble" ? 3 : 1.8), p: Math.random() * 6.28 })) };
    }
    el.addEventListener("pointermove", (e) => {
      if (reduce()) return;
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = `perspective(700px) rotateY(${x * 12}deg) rotateX(${-y * 10}deg) scale(1.02)`;
    });
    el.addEventListener("pointerleave", () => { el.style.transform = ""; });
    live.add(c);
    if (live.size === 1) requestAnimationFrame(frame);
  }
  function show(c, i) {
    c.imgs.forEach((im, j) => im.classList.toggle("on", j === i));
    const k = c.imgs[i]?.dataset.k;
    for (const v of c.el.querySelectorAll(".layers video")) {
      if (v.dataset.k === k) { try { v.loop = k === "base" || c.hold === i; v.currentTime = 0; v.play()?.then(() => v.classList.add("on")).catch(() => v.remove()); } catch {} }
      else { v.classList.remove("on"); try { v.pause(); } catch {} }
    }
    c.pips.forEach((p, j) => { p.classList.toggle("on", j === i); p.classList.toggle("held", j === i && c.hold === i); });
    c.anim?.cancel?.();
    if (!reduce()) c.anim = c.imgs[i]?.animate?.(STAGES[i][2], { duration: STAGES[i][1] + 1100, easing: i === 2 ? "cubic-bezier(.2,.7,.2,1)" : "ease-in-out", fill: "forwards" });
    c.stage = i;
  }
  function drawMotes(m, t) {
    const { g, W, H } = m; g.clearRect(0, 0, W, H);
    for (const p of m.ps) {
      if (m.kind === "sand") { p.x += p.v * 1.2; p.y += Math.sin(t / 700 + p.p) * .25; if (p.x > W + 6) { p.x = -6; p.y = Math.random() * H; } }
      else { p.y -= p.v * (m.kind === "leaf" ? .6 : 1); p.x += Math.sin(t / 900 + p.p) * (m.kind === "leaf" ? .5 : .2); if (p.y < -6) { p.y = H + 6; p.x = Math.random() * W; } }
      g.globalAlpha = Math.max(0, Math.min(1, (H - p.y) / 80) * Math.min(1, p.y / 60) * (.55 + .45 * Math.sin(t / 400 + p.p)));
      if (m.kind === "bubble") { g.strokeStyle = m.col; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.28); g.stroke(); }
      else if (m.kind === "leaf") { g.fillStyle = m.col; g.save(); g.translate(p.x, p.y); g.rotate(t / 700 + p.p); g.fillRect(-p.r * 1.6, -p.r * .6, p.r * 3.2, p.r * 1.2); g.restore(); }
      else { g.fillStyle = m.kind === "ember" ? (p.p > 3 ? "#ffb347" : m.col) : m.col; g.shadowColor = m.col; g.shadowBlur = 6; g.beginPath(); g.arc(p.x, p.y, m.kind === "sand" ? p.r * .7 : p.r, 0, 6.28); g.fill(); g.shadowBlur = 0; }
    }
  }
  function frame(t) {
    const still = reduce();
    for (const c of live) {
      if (!c.el.isConnected) { c.anim?.cancel?.(); live.delete(c); continue; }
      if (still || c.el.offsetParent === null) continue;
      if (c.imgs.length > 1 && c.hold == null && t >= c.next) { const i = (c.stage + 1) % c.imgs.length; show(c, i); c.next = t + STAGES[i][1]; }
      if (c.motes) drawMotes(c.motes, t);
    }
    if (live.size) requestAnimationFrame(frame);
  }
  // Cards start themselves when they reach the page.
  const scan = (root) => root.querySelectorAll?.(".lc-card[data-lc-live]").forEach((el) => requestAnimationFrame(() => mount(el)));
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && !n.ownerSVGElement) { if (n.matches?.(".lc-card[data-lc-live]")) requestAnimationFrame(() => mount(n)); else scan(n); } })
    .observe(document.documentElement, { childList: true, subtree: true });

  const css = document.createElement("style");
  css.id = "cornLivingCardCss";
  css.textContent = `
    .lc-card { position: relative; width: 100%; aspect-ratio: 7 / 10; border-radius: 14px; overflow: hidden; background: #1c160d; flex: none;
      box-shadow: 0 10px 24px rgba(0,0,0,.55); transition: transform .25s ease-out; isolation: isolate; }
    .lc-card .art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 22%; }
    .lc-card .layers { position: absolute; inset: 7.5% 0 0 0; background: #0d0a06; }
    .lc-card .layers img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 0%; transform-origin: 50% 0%; opacity: 0;
      transition: opacity 1000ms ease-in-out; will-change: opacity, transform; }
    .lc-card .layers img.on { opacity: 1; }
    .lc-card .layers video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 0%; opacity: 0; transition: opacity .35s; pointer-events: none; }
    .lc-card .layers video.on { opacity: 1; }
    .lc-card > video.lc-loop { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 22%; opacity: 0; transition: opacity .6s; pointer-events: none; }
    .lc-card > video.lc-loop.on { opacity: 1; }
    .lc-card .vig { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(ellipse 80% 70% at 50% 38%, transparent 55%, rgba(8,5,2,.55) 100%); }
    .lc-card .name { position: absolute; left: 0; right: 0; bottom: 0; padding: 26px 15% 9%; font: 700 17px/1.15 Georgia, serif; color: #fbeec4;
      background: linear-gradient(transparent, rgba(10,7,3,.94) 55%); text-shadow: 0 1px 2px #000; z-index: 3; }
    .lc-card .name small { display: block; font: 600 10.5px system-ui, sans-serif; letter-spacing: .12em; text-transform: uppercase; color: var(--c, #e7c76a); }
    .lc-card .fx, .lc-card .sheen, .lc-card canvas { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
    .lc-card .pips { position: absolute; top: 16%; right: 8.5%; display: flex; flex-direction: column; gap: 5px; z-index: 7; }
    .lc-card .pips i { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,240,200,.28); transition: background .4s, box-shadow .4s; }
    .lc-card .pips i.on { background: var(--c); box-shadow: 0 0 6px var(--c); }
    .lc-card .pips i { cursor: pointer; width: 9px; height: 9px; outline: 4px solid transparent; }
    .lc-card .pips i.held { outline: 2px solid #fff3cf; outline-offset: 2px; }
    .lc-card .frame { position: absolute; inset: 0; width: 100%; height: 100%; z-index: 6; pointer-events: none; overflow: visible; }
    .lc-card .frame .run { animation: lcRun 7s linear infinite; }
    .lc-card .frame .rune { animation: lcRune 3.2s ease-in-out infinite; }
    .lc-card .frame .gemglow { opacity: .6; animation: lcPulse 2.8s ease-in-out infinite; }
    .lc-card.fabled .name { padding: 26px 11% 7%; }
    .lc-card.renowned .name { padding: 26px 18px 14px; }
    .lc-card.renowned .sheen { background: linear-gradient(115deg, transparent 40%, rgba(240,246,255,.42) 48%, transparent 56%); background-size: 260% 100%; mix-blend-mode: screen; animation: lcSweep 6s ease-in-out infinite; }
    .lc-card.fabled .art, .lc-card.legendary .art { animation: lcBreathe 9s ease-in-out infinite alternate; transform-origin: 50% 10%; }
    .lc-card.fabled .sheen { background: linear-gradient(115deg, transparent 38%, rgba(255,248,210,.55) 48%, transparent 58%); background-size: 260% 100%; mix-blend-mode: screen; animation: lcSweep 4.6s ease-in-out infinite; }
    .lc-card.fabled .fx { background: linear-gradient(135deg, rgba(255,0,120,.09), rgba(255,220,0,.07), rgba(0,255,180,.09), rgba(80,120,255,.09), rgba(255,0,120,.09));
      background-size: 300% 300%; mix-blend-mode: color-dodge; animation: lcFoil 8s linear infinite; }
    .lc-card.legendary { box-shadow: 0 10px 24px rgba(0,0,0,.55), 0 0 18px color-mix(in srgb, var(--c) 45%, transparent); }
    .lc-card.legendary .name { background: linear-gradient(transparent, color-mix(in srgb, var(--c) 14%, rgba(10,7,3,.94)) 55%); }
    .lc-card.legendary .sheen { background: linear-gradient(115deg, transparent 40%, rgba(255,250,220,.5) 48%, transparent 56%); background-size: 260% 100%; mix-blend-mode: screen; animation: lcSweep 5.4s ease-in-out infinite; }
    @keyframes lcRun { to { stroke-dashoffset: -1000; } }
    @keyframes lcRune { 0%, 100% { opacity: .35; } 50% { opacity: .95; } }
    @keyframes lcSweep { 0%, 55% { background-position: 120% 0; } 85%, 100% { background-position: -40% 0; } }
    @keyframes lcFoil { to { background-position: 300% 300%; } }
    @keyframes lcBreathe { from { transform: scale(1.01) translate(0, 0); } to { transform: scale(1.06) translate(-1%, 0); } }
    @keyframes lcPulse { 50% { opacity: .95; } }
    @media (prefers-reduced-motion: reduce) { .lc-card *, .lc-card { animation: none !important; } }`;
  document.head.appendChild(css);

  window.CornLivingCard = { version: VERSION, card, leader, frameSVG, posed: (id) => POSED.has(id) };
})();
