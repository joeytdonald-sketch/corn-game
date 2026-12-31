// Stone UI (v0.172.0, grown in v0.173.0): the look of the 3D stone tablet carried into the 2D screens.
//
// Art (Midjourney, see docs/midjourney/jobs.csv) in assets/ui/:
//   stone_light.webp  pale weathered limestone, tiles seamlessly: buttons and medallions
//   stone_dark.webp   charcoal slate, tiles seamlessly: panels and frames
//   plaque.webp       a carved slate plaque with a gold inlay line (transparent surround): turn buttons
//   cardback.webp     the card back: carved slate, a gold ear of corn in a hexagon (v0.173, deck pile)
//   grave.webp        an empty carved niche with a withered corn stalk (v0.173, empty graveyard)
//
// It also exposes window.CornEmblem: the six carved faction emblems (the same marks as on the 3D
// tablet's rune band) as SVG, plus each faction's inlay colour and metal. The Leader banners and the
// My Decks screen use it; the title screen's faction buttons become stone medallions here.
(() => {
  const V = "0.173.0";
  const art = (n) => `assets/ui/${n}.webp?v=${V}`;
  const FACTIONS = ["Humanum", "Nereids", "Elphin", "Daemons", "Sylphs", "Duneborn", "Dwarves"];
  const INLAY = { Humanum: "#d8c27a", Nereids: "#69d4e8", Elphin: "#8ee08f", Daemons: "#d96855", Sylphs: "#b9a8ff", Duneborn: "#e8b85c", Dwarves: "#d8925c" };
  // light, mid and dark tone of each faction's metal (gold, sea-bronze, verdigris, iron-red, silver-violet, brass)
  const METAL = {
    Humanum: ["#fff1b8", "#c9a13b", "#6b4c12"], Nereids: ["#d6fbff", "#4fb3c8", "#14505e"], Elphin: ["#e9ffd8", "#6fae4e", "#24461a"],
    Daemons: ["#ffd2c2", "#b8442c", "#4a120a"], Sylphs: ["#f1ebff", "#9c8ae0", "#3b2f70"], Duneborn: ["#ffe9c0", "#c98b3a", "#5a3610"], Dwarves: ["#ffe2c8", "#b8693a", "#4a2614"],
  };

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
  // svg(f)                -> the emblem inlaid in its faction colour, for dark backgrounds
  // svg(f, {carved:true}) -> cut into pale stone: a dark groove with a light lower lip, for medallions
  function svg(f, opts = {}) {
    if (!INLAY[f]) return "";
    const g = (col, sw, extra = "") => `<g fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${extra}>${marks(f, col)}</g>`;
    const body = opts.carved
      ? g("rgba(255,255,255,.65)", 0.13, ' transform="translate(.03 .045)"') + g(METAL[f][2], 0.13) + g(INLAY[f], 0.05, ' opacity=".55"')
      : g(INLAY[f], opts.width || 0.12);
    return `<svg class="cg-emb" viewBox="-1 -1 2 2" aria-hidden="true" focusable="false">${body}</svg>`;
  }
  window.CornEmblem = { svg, INLAY, METAL, FACTIONS };

  const metalVars = FACTIONS.map((f) => `[data-faction="${f}"]{--m1:${METAL[f][0]};--m2:${METAL[f][1]};--m3:${METAL[f][2]};--inlay:${INLAY[f]}}`).join("");
  const STONE_BTN = `background: var(--stone-l) center/160px !important; color: #2b251b !important; border: 0 !important; border-radius: 9px !important;
      font-family: Georgia, "Times New Roman", serif !important; font-weight: 700 !important; text-decoration: none !important; text-shadow: 0 1px 0 rgba(255,255,255,.55);
      box-shadow: inset 0 2px 0 rgba(255,255,255,.5), inset 0 -3px 0 rgba(0,0,0,.28), 0 0 0 2px #b8913a, 0 0 0 3px #2e220c, 0 4px 10px rgba(0,0,0,.5) !important;
      cursor: pointer; transition: transform .12s, filter .12s;`;
  const FRAME = `background-image: linear-gradient(rgba(22,17,10,.84), rgba(22,17,10,.84)), var(--stone-d) !important; background-size: auto, 260px !important; background-repeat: repeat !important;
      box-shadow: inset 0 0 0 2px #8c8f94, inset 0 0 0 4px #3c3e42, inset 0 0 0 5px rgba(201,161,59,.9), 0 8px 20px rgba(0,0,0,.5) !important;`;

  const css = `
    :root { --stone-l: url("${art("stone_light")}"); --stone-d: url("${art("stone_dark")}"); --plaque: url("${art("plaque")}");
      --cardback: url("${art("cardback")}"); --grave: url("${art("grave")}"); }
    ${metalVars}
    .cg-emb { display: block; width: 100%; height: 100%; overflow: visible; }

    /* ---- carved stone buttons ---- */
    #titleScreen .ts-foot button, #decksScreenV154 .dk-head-actions button, #decksScreenV154 .dk-actions button { ${STONE_BTN} }
    #titleScreen .ts-foot button { padding: 6px 13px !important; font-size: 13px !important; }
    #decksScreenV154 .dk-head-actions button { padding: 6px 13px !important; font-size: 13px !important; }
    #decksScreenV154 .dk-actions button { padding: 3px 9px !important; font-size: 11.5px !important; }
    #decksScreenV154 .dk-head-actions .dk-primary { box-shadow: inset 0 2px 0 rgba(255,255,255,.5), inset 0 -3px 0 rgba(0,0,0,.28), 0 0 0 2px #f2c94c, 0 0 0 3px #2e220c, 0 0 14px rgba(242,201,76,.6) !important; }
    #decksScreenV154 .dk-actions .dk-danger { box-shadow: inset 0 2px 0 rgba(255,255,255,.5), inset 0 -3px 0 rgba(0,0,0,.28), 0 0 0 2px #b8442c, 0 0 0 3px #2e0c06 !important; color: #5a160c !important; }
    #titleScreen .ts-foot button:hover, #decksScreenV154 .dk-head-actions button:hover, #decksScreenV154 .dk-actions button:hover { filter: brightness(1.08); transform: translateY(-1px); }
    #titleScreen .ts-foot button:focus-visible, #decksScreenV154 .dk-head-actions button:focus-visible, #decksScreenV154 .dk-actions button:focus-visible { outline: 2px solid #f2c94c; outline-offset: 4px; }

    /* ---- the slate plaque: turn buttons ---- */
    /* (two ids: the dock's own "#boardActionDockV084 button" rule must lose) */
    #boardActionDockV084 #boardEndTurnV072, #boardActionDockV084 #mulliganBtn, #b3dRow.docked:not(.in-bar) #b3dToggle, #b3dRow.docked:not(.in-bar) #b3dView, #mulliganBtn#mulliganBtn {
      background: var(--plaque) center / 100% 100% no-repeat !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
      color: #f3dc95 !important; font-family: Georgia, "Times New Roman", serif !important; font-weight: 800 !important; letter-spacing: .06em;
      text-shadow: 0 1px 2px #000, 0 0 8px rgba(0,0,0,.8) !important; filter: drop-shadow(0 4px 6px rgba(0,0,0,.55)); }
    #boardActionDockV084 #boardEndTurnV072 { text-transform: uppercase; padding: 0 22px !important; }
    #mulliganBtn#mulliganBtn { text-transform: uppercase; font-size: 12px !important; padding: 8px 18px !important; }
    #b3dRow.docked:not(.in-bar) #b3dToggle, #b3dRow.docked:not(.in-bar) #b3dView { font-size: 11px !important; padding: 6px 14px !important; }
    @keyframes stEndGlow { 0%, 100% { filter: drop-shadow(0 0 4px rgba(242,201,76,.95)) drop-shadow(0 0 12px rgba(242,201,76,.55)) drop-shadow(0 4px 6px rgba(0,0,0,.55)); }
      50% { filter: drop-shadow(0 0 7px rgba(255,214,90,1)) drop-shadow(0 0 22px rgba(242,201,76,.8)) drop-shadow(0 4px 6px rgba(0,0,0,.55)); } }
    html body.lb-my-turn #boardActionDockV084 #boardEndTurnV072:not(:disabled) { color: #ffe9a8 !important; animation: stEndGlow 2.4s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) { html body.lb-my-turn #boardActionDockV084 #boardEndTurnV072:not(:disabled) { animation: none; filter: drop-shadow(0 0 6px rgba(242,201,76,.95)) drop-shadow(0 0 16px rgba(242,201,76,.6)); } }
    #boardActionDockV084 #boardEndTurnV072:hover:not(:disabled), #mulliganBtn#mulliganBtn:hover:not(:disabled), #b3dRow.docked button:hover { filter: brightness(1.15) drop-shadow(0 0 6px rgba(242,201,76,.6)); }
    #boardActionDockV084 #boardEndTurnV072:disabled, #mulliganBtn#mulliganBtn:disabled { filter: grayscale(.7) brightness(.75); }

    /* ---- title screen: faction medallions and stone-rimmed mode cards ---- */
    #titleScreen .ts-factions { gap: 12px !important; }
    #titleScreen .ts-factions button { width: 50px !important; height: 50px !important; padding: 0 !important; border-radius: 50% !important; display: grid !important; place-items: center;
      background: var(--stone-l) center/110px !important; border: 0 !important;
      box-shadow: inset 0 2px 0 rgba(255,255,255,.45), inset 0 -3px 5px rgba(0,0,0,.45), 0 0 0 2px var(--m2), 0 0 0 4px var(--m3), 0 4px 10px rgba(0,0,0,.6) !important; }
    #titleScreen .ts-factions button[aria-pressed="true"], #titleScreen .ts-factions button:hover {
      box-shadow: inset 0 2px 0 rgba(255,255,255,.45), inset 0 -3px 5px rgba(0,0,0,.45), 0 0 0 2px var(--m2), 0 0 0 4px var(--m3), 0 0 20px var(--m2) !important; }
    #titleScreen .ts-factions button .cg-emb { width: 64%; height: 64%; }
    /* v0.199: seven factions: on a phone the row has to shrink, or the first and last run off the screen. */
    @media (max-width: 460px) {
      #titleScreen .ts-factions { gap: min(6px, 1.6vw) !important; }
      #titleScreen .ts-factions button { width: min(42px, 11.4vw) !important; height: min(42px, 11.4vw) !important; }
    }
    #titleScreen .ts-mode { border: 0 !important; box-shadow: 0 0 0 3px #8c8f94, 0 0 0 5px #3c3e42, 0 0 0 6px #c9a13b, 0 10px 22px rgba(0,0,0,.6) !important; }
    #titleScreen .ts-mode:hover, #titleScreen .ts-mode:focus-visible { box-shadow: 0 0 0 3px #a9adb3, 0 0 0 5px #3c3e42, 0 0 0 6px #f2c94c, 0 12px 30px rgba(0,0,0,.7), 0 0 24px color-mix(in srgb, var(--tf, #f2c94c) 40%, transparent) !important; }

    /* ---- in a match: stone frames, Leader rings in faction metal ---- */
    /* the side panel keeps its faction-tinted gradient and gains the carved stone rim */
    html body #bfSide .bs-preview.bs-preview { border: 0 !important; border-radius: 12px !important;
      box-shadow: inset 0 0 0 2px #8c8f94, inset 0 0 0 4px #3c3e42, inset 0 0 0 5px rgba(201,161,59,.9), 0 8px 20px rgba(0,0,0,.5) !important; }
    .lb-banner { border-color: #9a9ea4 !important;
      background: radial-gradient(120% 140% at 0% 50%, color-mix(in srgb, var(--seat) 22%, transparent), transparent 60%),
        linear-gradient(180deg, rgba(34,27,17,.86), rgba(12,10,7,.9)), var(--stone-d) center/260px !important;
      box-shadow: inset 0 0 0 1px rgba(0,0,0,.6), inset 0 0 0 3px rgba(140,143,148,.35), inset 0 0 0 4px rgba(201,161,59,.55), 0 8px 22px rgba(0,0,0,.6) !important; }
    .lb-banner.right { background: radial-gradient(120% 140% at 100% 50%, color-mix(in srgb, var(--seat) 22%, transparent), transparent 60%),
        linear-gradient(180deg, rgba(34,27,17,.86), rgba(12,10,7,.9)), var(--stone-d) center/260px !important; }
    .lb-banner[data-faction] .lb-portrait { box-shadow: 0 0 0 2px var(--m2), 0 0 0 4px var(--m3), 0 0 12px color-mix(in srgb, var(--m2) 60%, transparent), 0 3px 10px rgba(0,0,0,.7) !important; }
    .lb-emb { display: inline-block; width: .95em; height: .95em; vertical-align: -.12em; margin-right: .35em; filter: drop-shadow(0 0 3px rgba(0,0,0,.8)); }

    /* ---- My Decks: grouped by faction ---- */
    #decksScreenV154 .dk-facs { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
    #decksScreenV154 .dk-fac { ${FRAME} border-radius: 12px; padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
    #decksScreenV154 .dk-fac-head { display: flex; align-items: center; gap: 10px; padding-bottom: 7px; border-bottom: 1px solid color-mix(in srgb, var(--m2) 45%, transparent); }
    #decksScreenV154 .dk-fac-emb { width: 34px; height: 34px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--stone-l) center/90px;
      box-shadow: inset 0 1px 0 rgba(255,255,255,.45), inset 0 -2px 3px rgba(0,0,0,.4), 0 0 0 2px var(--m2), 0 0 0 3px var(--m3), 0 0 10px color-mix(in srgb, var(--m2) 50%, transparent); }
    #decksScreenV154 .dk-fac-emb .cg-emb { width: 66%; height: 66%; }
    #decksScreenV154 .dk-fac-head b { font: 700 17px Georgia, serif; color: var(--m1); letter-spacing: .05em; }
    #decksScreenV154 .dk-fac-head small { margin-left: auto; color: #bfae8a; font-size: 12px; }
    #decksScreenV154 .dk-tile[data-faction] { background: linear-gradient(90deg, color-mix(in srgb, var(--m2) 18%, #231c11), #231c11 65%); border: 0; border-left: 3px solid var(--m2); }
    #decksScreenV154 .dk-tile[data-faction] .dk-portrait { border-radius: 50%; box-shadow: 0 0 0 2px var(--m2), 0 0 0 3px var(--m3); }
    /* ---- v0.173: card back and the empty graveyard ---- */
    body.corn-skin .pile-slot .deck-back.deck-back { background: var(--cardback) center / cover no-repeat !important; border: 0 !important; border-radius: 8px !important;
      box-shadow: 0 0 0 1px rgba(201,161,59,.7), 2px 2px 0 #14100a, 4px 4px 0 #2a2418, 5px 5px 0 #14100a, 0 10px 20px rgba(0,0,0,.6) !important; font-size: 0 !important; }
    body.corn-skin .pile-slot .grave-empty.grave-empty { background: var(--grave) center / cover no-repeat !important; border: 0 !important; border-radius: 8px !important;
      box-shadow: 0 0 0 1px rgba(140,143,148,.6), 0 8px 18px rgba(0,0,0,.5) !important; align-items: end !important; padding: 0 0 7px !important; }
    body.corn-skin .pile-slot .grave-empty span { font: 700 10px Georgia, serif; letter-spacing: .14em; text-transform: uppercase; color: rgba(222,205,160,.8); text-shadow: 0 1px 2px #000; }

    /* ---- v0.173: the "Your turn" call on the slate plaque ---- */
    html body #lbTurnCall { background: var(--plaque) center / 100% 100% no-repeat !important; border: 0 !important; border-radius: 0 !important;
      box-shadow: none !important; padding: 22px 46px 22px 30px !important; filter: drop-shadow(0 0 24px color-mix(in srgb, var(--seat) 45%, transparent)) drop-shadow(0 16px 30px rgba(0,0,0,.7)); }
    html body #lbTurnCall .lbt-portrait { box-shadow: 0 0 0 2px var(--m2, #c9a13b), 0 0 0 4px var(--m3, #3a2a0e), 0 0 16px color-mix(in srgb, var(--m2, #c9a13b) 60%, transparent) !important; border: 0 !important; }
    #lbTurnCall .lbt-emb { display: inline-block; width: 1.15em; height: 1.15em; vertical-align: -.25em; margin-right: .45em; }

    /* ---- v0.173: Versus Bot / Start Match ---- */
    #setupScreen fieldset { background-image: linear-gradient(rgba(22,17,10,.8), rgba(22,17,10,.8)), var(--stone-d) !important; background-size: auto, 260px !important; background-repeat: repeat !important; background-position: 0 0 !important;
      box-shadow: inset 0 0 0 2px rgba(140,143,148,.45), inset 0 0 0 3px rgba(60,62,66,.8), 0 8px 18px rgba(0,0,0,.45) !important; }
    #setupScreen fieldset legend { font-family: Georgia, serif !important; letter-spacing: .06em; text-shadow: 0 1px 2px #000; }
    #setupScreen #opGallery { ${FRAME} border: 0 !important; }
    #setupScreen #opGallery button[data-faction] img { border: 0 !important; box-shadow: 0 0 0 2px var(--m2), 0 0 0 3px var(--m3); }
    #setupScreen #opGallery button[data-faction].on img { box-shadow: 0 0 0 2px var(--m1), 0 0 0 4px var(--m2), 0 0 14px var(--m2); }
    #setupScreen #opGallery button.on { background: linear-gradient(180deg, color-mix(in srgb, var(--m2, #c9a13b) 30%, transparent), rgba(0,0,0,.3)) !important; }
    /* ":not(#st)" adds an id's weight: the older "body #setupScreen .su-ready button:not(...)" rule must lose */
    #setupScreen .setup-actions button:not(#st) { ${STONE_BTN} padding: 7px 14px !important; font-size: 13.5px !important; }
    #setupScreen .setup-actions button:not(#st):hover { filter: brightness(1.08); transform: translateY(-1px); }
    #setupScreen .setup-actions #setupStartBtn.primary-action:not(#st) { background: var(--plaque) center / 100% 100% no-repeat !important; box-shadow: none !important; border-radius: 0 !important;
      color: #ffe9a8 !important; text-shadow: 0 1px 2px #000 !important; padding: 12px 30px !important; font-size: 15px !important; text-transform: uppercase; letter-spacing: .08em;
      filter: drop-shadow(0 0 8px rgba(242,201,76,.6)) drop-shadow(0 4px 6px rgba(0,0,0,.55)); }
    #setupScreen select { background-color: #1c1610 !important; border: 1px solid #8c8f94 !important; box-shadow: inset 0 1px 3px rgba(0,0,0,.6), 0 0 0 1px rgba(201,161,59,.35) !important; color: #f3e7c9 !important; }

    /* ---- v0.173: victory screen buttons ---- */
    #vicScreen .vic-actions button.vic-rematch:not(#st) { background: var(--plaque) center / 100% 100% no-repeat !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important;
      color: #ffe9a8 !important; font: 800 16px Georgia, serif !important; letter-spacing: .08em; text-transform: uppercase; padding: 12px 30px !important; text-shadow: 0 1px 2px #000;
      filter: drop-shadow(0 0 10px rgba(242,201,76,.6)) drop-shadow(0 4px 6px rgba(0,0,0,.6)); }
    #vicScreen .vic-actions button.ghost:not(#st) { ${STONE_BTN} font-size: 14px !important; padding: 9px 16px !important; }
    #vicScreen .vic-actions button:not(#st):hover { filter: brightness(1.1); }

    /* ---- v0.173: the Harvest Run fight box, in stone (harvest-run.js places it under the enemy banner) ---- */
    #hrHud:not(#st) { ${FRAME} border: 0 !important; border-radius: 10px !important; }
    #hrHud:not(#st) button { ${STONE_BTN} padding: 3px 10px !important; font-size: 12px !important; }

    /* ---- v0.173: the small controls ---- */
    #bfSide .bs-turn .bs-round { background: var(--stone-l) center/120px !important; color: #2b251b !important; border: 0 !important; text-shadow: 0 1px 0 rgba(255,255,255,.5);
      box-shadow: inset 0 1px 0 rgba(255,255,255,.5), inset 0 -2px 0 rgba(0,0,0,.28), 0 0 0 2px #b8913a, 0 0 0 3px #2e220c !important; }
    #bfSide .bs-turn .bs-round b { color: #2b251b !important; }
    #bfSide .bs-turn :is(.bs-export, .bs-resync) { ${STONE_BTN} padding: 3px 8px !important; font-size: 11.5px !important; }
    #boardOverlayBar .bo-modes button, #boardOverlayBar .bo-layers-btn { background: linear-gradient(rgba(26,21,14,.7), rgba(26,21,14,.7)), var(--stone-d) center/120px !important; color: #e6d7b0 !important;
      border: 0 !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 0 0 1px #6f7378, 0 0 0 2px #241c10 !important; font-family: Georgia, serif !important; }
    #boardOverlayBar .bo-modes button[aria-checked="true"], #boardOverlayBar .bo-modes button.on, #boardOverlayBar .bo-modes button[aria-pressed="true"] {
      background: var(--stone-l) center/120px !important; color: #2b251b !important; text-shadow: 0 1px 0 rgba(255,255,255,.5); box-shadow: inset 0 1px 0 rgba(255,255,255,.5), 0 0 0 1px #b8913a, 0 0 0 2px #2e220c !important; }
  `;
  const style = document.createElement("style");
  style.id = "uiStoneV172";
  style.textContent = css;
  document.head.appendChild(style);

  // The title screen's faction buttons: text symbols become carved medallions.
  function medallions() {
    document.querySelectorAll("#titleScreen .ts-factions button").forEach((b) => {
      const f = b.getAttribute("aria-label");
      if (!INLAY[f] || b.dataset.stone) return;
      b.dataset.stone = "1";
      b.dataset.faction = f;
      b.innerHTML = svg(f, { carved: true });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", medallions);
  else medallions();
})();
