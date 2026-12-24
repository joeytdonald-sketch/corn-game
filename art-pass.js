// v0.125 — art pass: terrain textures and UI polish, drawn in code.
//
// Tiles: the wood-plank tile images are replaced with painted-style terrain
// textures built as SVG: a golden corn field for Plains, canopy for Forest,
// rippled water, shallow Flood over grass, and faceted rock for Mountain.
// Each terrain has three variants, picked per hex, so the board doesn't
// repeat. Textures stay muted so move/attack highlights and pieces stay readable.
// Real painted textures can replace these later: see docs/art_brief_v0_125.md.
//
// UI: one gold-framed panel style, serif headings and a stronger End Turn button.
(function () {
  "use strict";

  const VERSION = "0.125.3";
  const W = 220;
  const H = 200;

  function seeded(seed) {
    let h = 2166136261 ^ seed;
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
  const svgUri = (body, defs = "") =>
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`)}`;

  const PAINTERS = {
    Plains(r) {
      // A corn field seen from above: broad diagonal furrows, light and shade,
      // with a scatter of ripe ears catching the sun.
      const furrows = rep(9, (i) => {
        const y = -60 + i * 34 + r() * 8;
        return `<path d="M-20 ${y} L${W + 20} ${y + 90}" stroke="${i % 2 ? "#e2b85a" : "#9a6f26"}" stroke-width="${14 + r() * 6}" opacity="${i % 2 ? 0.55 : 0.45}" stroke-linecap="round"/>`;
      });
      const ears = rep(22, () => {
        const x = r() * W, y = r() * H, a = 20 + r() * 20;
        return `<g transform="translate(${x} ${y}) rotate(${a})"><ellipse rx="3.8" ry="9" fill="#f6d77e" opacity=".75"/><path d="M0 9 q-6 8 -12 10 M0 9 q6 8 12 10" stroke="#6f8a2e" stroke-width="2" fill="none" opacity=".55"/></g>`;
      });
      return svgUri(`<rect width="${W}" height="${H}" fill="url(#g)"/>${furrows}${ears}<rect width="${W}" height="${H}" fill="url(#l)"/>`,
        `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c99a40"/><stop offset="1" stop-color="#a57828"/></linearGradient>` +
        `<radialGradient id="l" cx="30%" cy="25%" r="80%"><stop offset="0" stop-color="#fff2c4" stop-opacity=".16"/><stop offset="1" stop-color="#3a2508" stop-opacity=".28"/></radialGradient>`);
    },
    Forest(r) {
      const crowns = rep(34, () => {
        const x = r() * W, y = r() * H, s = 16 + r() * 18;
        const c = ["#2c5a32", "#356a3a", "#244d2b", "#3f7743"][Math.floor(r() * 4)];
        return `<circle cx="${x + 3}" cy="${y + 4}" r="${s}" fill="#0c1f10" opacity=".45"/><circle cx="${x}" cy="${y}" r="${s}" fill="${c}"/><circle cx="${x - s * 0.3}" cy="${y - s * 0.3}" r="${s * 0.45}" fill="#5f9a5b" opacity=".35"/>`;
      });
      return svgUri(`<rect width="${W}" height="${H}" fill="#1c3a21"/>${crowns}<rect width="${W}" height="${H}" fill="url(#l)"/>`,
        `<radialGradient id="l" cx="30%" cy="25%" r="85%"><stop offset="0" stop-color="#d8ffd0" stop-opacity=".12"/><stop offset="1" stop-color="#03100a" stop-opacity=".3"/></radialGradient>`);
    },
    Water(r) {
      const waves = rep(16, (i) => {
        const y = i * 13 + r() * 6, x = -20 + r() * 30, len = 50 + r() * 60;
        return `<path d="M${x} ${y} q${len / 4} -5 ${len / 2} 0 t${len / 2} 0" stroke="#8cc3ee" stroke-width="${1.2 + r() * 1.4}" fill="none" opacity="${0.25 + r() * 0.3}" transform="translate(${r() * W * 0.7} 0)"/>`;
      });
      const glints = rep(10, () => `<circle cx="${r() * W}" cy="${r() * H}" r="${0.8 + r() * 1.4}" fill="#e6f6ff" opacity=".6"/>`);
      return svgUri(`<rect width="${W}" height="${H}" fill="url(#g)"/>${waves}${glints}`,
        `<linearGradient id="g" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="#2a6aa6"/><stop offset="1" stop-color="#173f73"/></linearGradient>`);
    },
    Flood(r) {
      const grass = rep(40, () => {
        const x = r() * W, y = r() * H;
        return `<path d="M${x} ${y} l${r() * 4 - 2} -9" stroke="#5f9a4f" stroke-width="2" opacity=".5"/>`;
      });
      const ripples = rep(7, () => {
        const x = r() * W, y = r() * H, s = 8 + r() * 18;
        return `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${s * 0.45}" fill="none" stroke="#d7f6ff" stroke-width="1.3" opacity=".45"/>`;
      });
      return svgUri(`<rect width="${W}" height="${H}" fill="#3b7f6c"/>${grass}<rect width="${W}" height="${H}" fill="#57b8cf" opacity=".55"/>${ripples}`);
    },
    Mountain(r) {
      const facets = rep(26, () => {
        const x = r() * W, y = r() * H, s = 18 + r() * 26;
        const light = r() > 0.5;
        return `<path d="M${x} ${y - s} L${x + s * 0.9} ${y + s * 0.5} L${x - s * 0.8} ${y + s * 0.6}Z" fill="${light ? "#8c8b92" : "#55545b"}" opacity=".75"/>` +
          `<path d="M${x} ${y - s} L${x + s * 0.9} ${y + s * 0.5} L${x + s * 0.1} ${y + s * 0.2}Z" fill="#2f2e34" opacity=".45"/>` +
          (r() > 0.7 ? `<path d="M${x} ${y - s} L${x + s * 0.22} ${y - s * 0.62} L${x - s * 0.2} ${y - s * 0.6}Z" fill="#eef1f5" opacity=".85"/>` : "");
      });
      return svgUri(`<rect width="${W}" height="${H}" fill="#66656c"/>${facets}<rect width="${W}" height="${H}" fill="url(#l)"/>`,
        `<radialGradient id="l" cx="30%" cy="20%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></radialGradient>`);
    },
  };

  const TEXTURES = {};
  for (const [terrain, paint] of Object.entries(PAINTERS)) {
    TEXTURES[terrain] = [1, 2, 3].map((v) => paint(seeded(terrain.length * 97 + v * 7919)));
  }

  function textureFor(terrain, hexKey) {
    const set = TEXTURES[terrain];
    if (!set) return null;
    let h = 0;
    for (const ch of String(hexKey)) h = (h * 31 + ch.charCodeAt(0)) | 0;
    return set[Math.abs(h) % set.length];
  }

  const TERRAIN_FROM_FILE = { plains: "Plains", forest: "Forest", water: "Water", flood: "Flood", mountain: "Mountain" };

  function paintTiles() {
    const svg = document.getElementById("boardSvg");
    if (!svg) return;
    for (const image of svg.querySelectorAll("image")) {
      const href = image.getAttribute("href") || image.getAttribute("xlink:href") || "";
      // v0.186.11: the ground is kept between renders; skip tiles already painted (or not tiles).
      const seen = `${href}|${image.dataset.terrain || ""}`;
      if (image.__apSeen === seen) continue;
      const match = href.match(/tile_terrain_(\w+)\.png/);
      const terrain = image.dataset.terrain || (match && TERRAIN_FROM_FILE[match[1]]);
      if (!terrain || (!match && !href.startsWith("data:image/svg"))) { image.__apSeen = seen; continue; }
      const key = image.dataset.hex || image.closest("pattern")?.id || "";
      const uri = textureFor(terrain, key);
      if (uri && href !== uri) image.setAttribute("href", uri);
      image.__apSeen = `${uri || href}|${image.dataset.terrain || ""}`;
    }
  }

  function installStyles() {
    if (document.getElementById("apStyles")) return;
    const style = document.createElement("style");
    style.id = "apStyles";
    style.textContent = `
      /* One panel style: dark leather, a fine gold rule and serif headings. */
      body.bf-wide #bfSide {
        background: linear-gradient(180deg, rgba(30, 23, 13, .97), rgba(11, 9, 6, .97));
        border-right: 1px solid rgba(233, 200, 115, .45);
        box-shadow: inset -1px 0 0 rgba(0, 0, 0, .6), 6px 0 18px rgba(0, 0, 0, .35);
      }
      #bfSide .bs-turn, #bfSide .bs-leader, #bfSide .bs-preview {
        border-color: rgba(233, 200, 115, .28) !important;
        box-shadow: inset 0 1px 0 rgba(255, 236, 180, .08);
      }
      #bfSide .bs-turn-line, #bfSide .bs-leader-name { font-family: Georgia, "Times New Roman", serif; letter-spacing: .01em; color: #f6dc97; }
      #bfSide .bs-meta { color: #b9a983; }

      /* End Turn: the main action, so it reads as a button worth pressing. */
      button[id*="endTurn" i], .bf-end-turn, #v084EndTurn {
        font-family: Georgia, "Times New Roman", serif !important; letter-spacing: .08em !important;
        background: linear-gradient(180deg, #6b4a1c, #3a260d) !important; color: #ffe7a6 !important;
        border: 1px solid #e9c873 !important; border-radius: 12px !important;
        box-shadow: inset 0 1px 0 rgba(255, 236, 180, .35), 0 0 0 1px rgba(0, 0, 0, .6), 0 6px 16px rgba(0, 0, 0, .55) !important;
        text-shadow: 0 1px 2px rgba(0, 0, 0, .8);
      }
      button[id*="endTurn" i]:hover, .bf-end-turn:hover, #v084EndTurn:hover { filter: brightness(1.15); }

      /* ---------- card frame (hand, card preview, draft) ----------
         One frame everywhere: a border in the faction's colour with a gold hairline
         inside it, a rounded art window, a gem for the cost, a name ribbon whose
         colour says the card type, and (where there is room) rules on parchment. */
      [data-faction] { --fc: #b9b2a2; --fd: #3b382f; }
      [data-faction="Humanum"] { --fc: #e0b75c; --fd: #5a4216; }
      [data-faction="Nereids"] { --fc: #48c1d2; --fd: #123f4a; }
      [data-faction="Elphin"]  { --fc: #79c76b; --fd: #1f4a22; }
      [data-faction="Daemons"] { --fc: #ff7a3c; --fd: #4a140a; }
      :root { --rib-unit: #e9c873; --rib-spell: #a99bff; --rib-artifact: #cfd8e0; --rib-leader: #ff8f7a; }

      /* Hand */
      body #hand .v062-hand-card.vp-card {
        padding: 3px !important; border-radius: 10px !important; border: 2px solid var(--vp-c) !important;
        background: linear-gradient(165deg, color-mix(in srgb, var(--vp-d) 92%, #000) 0%, #0e0b07 78%) !important;
        box-shadow: inset 0 0 0 1px rgba(255, 228, 160, .5), inset 0 0 0 3px rgba(0, 0, 0, .45), 0 0 9px color-mix(in srgb, var(--vp-c) 35%, transparent), 0 6px 14px rgba(0, 0, 0, .5) !important;
        transition: transform .15s ease, box-shadow .15s ease, filter .15s ease !important;
      }
      body #hand .v062-hand-card.vp-card:not(.unaffordable):hover {
        transform: translateY(-7px) scale(1.04);
        box-shadow: inset 0 0 0 1px rgba(255, 228, 160, .7), 0 0 18px color-mix(in srgb, var(--vp-c) 60%, transparent), 0 12px 20px rgba(0, 0, 0, .6) !important;
      }
      body #hand .vp-card .hand-card-image {
        border-radius: 7px 7px 3px 3px; border: 1px solid rgba(255, 228, 160, .45) !important;
        -webkit-mask-image: none !important; mask-image: none !important;
        box-shadow: inset 0 0 12px rgba(0, 0, 0, .6);
      }
      body #hand .vp-card .hand-card-cost {
        left: 1px !important; top: 1px !important; width: 26px !important; height: 29px !important;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .8));
      }
      body #hand .vp-card .hand-card-name {
        --rib: var(--rib-unit);
        margin: -11px 1px 0 !important; padding: 2px 4px 3px !important; border-radius: 3px !important;
        border: 1px solid var(--rib) !important; border-width: 1px 0 !important;
        background: linear-gradient(180deg, #3b2d15, #150f08) !important;
        color: #fbeccb !important; font-family: Georgia, "Times New Roman", serif !important; letter-spacing: .02em;
        box-shadow: 0 2px 5px rgba(0, 0, 0, .7), inset 0 1px 0 rgba(255, 236, 180, .2) !important;
      }
      body #hand .vp-card.vp-t-spell .hand-card-name { --rib: var(--rib-spell); background: linear-gradient(180deg, #2a2346, #110d1d) !important; }
      body #hand .vp-card.vp-t-artifact .hand-card-name { --rib: var(--rib-artifact); background: linear-gradient(180deg, #2c3238, #101316) !important; }
      body #hand .vp-card .vp-type { border-color: rgba(255, 228, 160, .7) !important; color: #fbeccb !important; background: rgba(12, 9, 6, .85) !important; }
      body #hand .vp-card .vp-rules { color: #eadcb8 !important; margin-top: 4px !important; }
      body #hand .vp-card.vp-t-unit .vp-rules { color: var(--vp-c) !important; }

      /* Card preview (left panel) */
      #bfSide .bs-preview[data-faction] {
        border: 2px solid var(--fc) !important; border-radius: 12px !important;
        background: linear-gradient(170deg, color-mix(in srgb, var(--fd) 85%, #000) 0%, #0e0b07 62%) !important;
        box-shadow: inset 0 0 0 1px rgba(255, 228, 160, .45), 0 6px 16px rgba(0, 0, 0, .5) !important;
      }
      #bfSide .bs-preview[data-faction] .bs-preview-label { border-bottom: 1px solid rgba(255, 228, 160, .2); color: var(--fc); }
      #bfSide .bs-preview[data-faction] .bs-art {
        margin: 6px 6px 0; border-radius: 8px; overflow: hidden;
        border: 1px solid rgba(255, 228, 160, .5); box-shadow: inset 0 0 18px rgba(0, 0, 0, .6);
      }
      #bfSide .bs-preview[data-faction] .bs-cost {
        width: 30px !important; height: 34px !important; border-radius: 0 !important; border: 0 !important;
        clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
        background: radial-gradient(circle at 35% 30%, #fff2b8 0 12%, #f0c64c 40%, #9a6a12 100%) !important;
        color: #201503 !important; font: 800 15px/1 Georgia, serif !important;
      }
      #bfSide .bs-preview[data-faction] .bs-name {
        --rib: var(--rib-unit);
        margin: -16px -4px 0; position: relative; padding: 4px 8px 5px; text-align: center;
        font: 700 15px/1.15 Georgia, "Times New Roman", serif; color: #fbeccb; letter-spacing: .02em;
        background: linear-gradient(180deg, #3b2d15, #150f08); border: 1px solid var(--rib); border-width: 1px 0;
        box-shadow: 0 3px 8px rgba(0, 0, 0, .7);
      }
      #bfSide .bs-preview[data-type="Spell"] .bs-name { --rib: var(--rib-spell); background: linear-gradient(180deg, #2a2346, #110d1d); }
      #bfSide .bs-preview[data-type="Artifact"] .bs-name { --rib: var(--rib-artifact); background: linear-gradient(180deg, #2c3238, #101316); }
      #bfSide .bs-preview[data-type="Leader"] .bs-name { --rib: var(--rib-leader); }
      #bfSide .bs-preview[data-faction] .bs-type { text-align: center; margin-top: 3px; color: var(--fc); opacity: .85; }
      #bfSide .bs-preview[data-faction] .bs-stat { background: rgba(0, 0, 0, .35); border: 1px solid rgba(255, 228, 160, .18); }
      #bfSide .bs-preview[data-faction] .bs-stat:nth-child(1) b { color: #ffb36b; }
      #bfSide .bs-preview[data-faction] .bs-stat:nth-child(2) b { color: #ff8b8b; }
      #bfSide .bs-preview[data-faction] .bs-text {
        padding: 7px 9px; border-radius: 6px; color: #2b1e0d; font: 12.5px/1.4 Georgia, "Times New Roman", serif;
        background: linear-gradient(180deg, #f1e5c3, #dcc895); box-shadow: inset 0 0 0 1px rgba(90, 60, 20, .35), inset 0 0 14px rgba(120, 80, 30, .25);
      }
      #bfSide .bs-preview[data-faction] .bs-flavour { text-align: center; }

      /* Draft offers */
      #draftOverlay .dr-card[data-faction] {
        padding: 6px; border: 2px solid var(--fc); border-radius: 14px;
        background: linear-gradient(170deg, color-mix(in srgb, var(--fd) 88%, #000) 0%, #0e0b07 62%);
        box-shadow: inset 0 0 0 1px rgba(255, 228, 160, .45), 0 10px 26px rgba(0, 0, 0, .65);
      }
      #draftOverlay .dr-card[data-faction]:hover, #draftOverlay .dr-card[data-faction]:focus-visible {
        border-color: var(--fc); box-shadow: inset 0 0 0 1px rgba(255, 228, 160, .7), 0 0 24px color-mix(in srgb, var(--fc) 55%, transparent), 0 12px 28px rgba(0, 0, 0, .7);
      }
      #draftOverlay .dr-card[data-faction] .dr-art { border-radius: 9px; border: 1px solid rgba(255, 228, 160, .5); height: 170px; }
      #draftOverlay .dr-card[data-faction] .dr-body { padding: 8px 4px 4px; }
      #draftOverlay .dr-card[data-faction] .dr-name { font: 700 17px/1.15 Georgia, "Times New Roman", serif; color: #fbeccb; align-items: center; }
      #draftOverlay .dr-card[data-faction] .dr-cost {
        min-width: 30px; height: 34px; border-radius: 0; clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%);
        background: radial-gradient(circle at 35% 30%, #fff2b8 0 12%, #f0c64c 40%, #9a6a12 100%); color: #201503; font: 800 15px/1 Georgia, serif;
      }
      #draftOverlay .dr-card[data-faction] .dr-text {
        padding: 7px 9px; border-radius: 6px; color: #2b1e0d; font: 13px/1.4 Georgia, "Times New Roman", serif;
        background: linear-gradient(180deg, #f1e5c3, #dcc895); box-shadow: inset 0 0 0 1px rgba(90, 60, 20, .35), inset 0 0 14px rgba(120, 80, 30, .25);
      }
      #draftOverlay .dr-card[data-faction] .dr-text em { color: #4a3418; }
    `;
    document.head.appendChild(style);
  }

  if (typeof render === "function" && !render.__apWrapped) {
    const previous = render;
    render = function () {
      const result = previous.apply(this, arguments);
      try { paintTiles(); } catch (error) { console.warn("Art pass tiles:", error); }
      return result;
    };
    render.__apWrapped = true;
  }
  // Painted art is 2:3 portrait, but the art windows in the hand, card
  // preview and draft are wider, so `cover` keeps only a band of each picture.
  // Centring that band cut heads off: people's faces sit in the upper third.
  // Most art is aimed a little above centre; scenes (Spells), objects
  // (Artifacts) and animals or tiny creatures, whose subject fills the
  // middle of the picture, stay centred.
  const CENTRED_UNITS = [
    "nereid_ancient_kraken", "nereid_kraken_spawn", "nereid_shellback_turtle",
    "elphin_blightfang_spider", "elphin_deathcap_lurker", "elphin_elder_ironbark",
    "elphin_heartwood_colossus", "elphin_mossback_treant", "elphin_nettle_sprite",
    "daemon_cinder_imp", "daemon_ember_sprite", "daemon_imp_matron"
  ];
  const ART_IMAGES = ["#draftOverlay .dr-art", "#hand .hand-card-image", "#bfSide .bs-art img",
    ".showcase-art img", ".vanity-card .vc-art img"];

  function installArtFocus() {
    if (document.getElementById("apArtFocus")) return;
    const db = window.CARD_DB || {};
    const centred = Object.keys(db).filter((id) => db[id] && (db[id].type === "Spell" || db[id].type === "Artifact"))
      .concat(CENTRED_UNITS);
    const pick = (ids) => ids.flatMap((id) => ART_IMAGES.map((sel) => `${sel}[src*="/${id}.png"]`)).join(",\n");
    const style = document.createElement("style");
    style.id = "apArtFocus";
    style.textContent = `${ART_IMAGES.join(", ")} { object-position: 50% 22% !important; }\n`
      + (centred.length ? `${pick(centred)} { object-position: 50% 50% !important; }\n` : "");
    document.head.appendChild(style);
  }

  installStyles();
  installArtFocus();
  try { paintTiles(); } catch (error) { /* board not drawn yet */ }
  window.CornArtPass = { version: VERSION, TEXTURES, paintTiles };
})();
