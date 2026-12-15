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

  const VERSION = "0.125.0";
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
      const match = href.match(/tile_terrain_(\w+)\.png/);
      const terrain = image.dataset.terrain || (match && TERRAIN_FROM_FILE[match[1]]);
      if (!terrain || (!match && !href.startsWith("data:image/svg"))) continue;
      const key = image.dataset.hex || image.closest("pattern")?.id || "";
      const uri = textureFor(terrain, key);
      if (uri && href !== uri) image.setAttribute("href", uri);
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

      /* Hand cards: a gold frame with a soft inner shadow, and a lift on hover. */
      #hand .v062-hand-card {
        border: 1px solid rgba(233, 200, 115, .6) !important;
        box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .55), 0 4px 10px rgba(0, 0, 0, .5) !important;
        transition: transform .15s ease, box-shadow .15s ease !important;
      }
      #hand .v062-hand-card:hover { transform: translateY(-6px); box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .55), 0 0 14px rgba(233, 200, 115, .45), 0 10px 18px rgba(0, 0, 0, .6) !important; }
      #hand .v062-hand-card .hand-card-name { font-family: Georgia, "Times New Roman", serif; }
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
  installStyles();
  try { paintTiles(); } catch (error) { /* board not drawn yet */ }
  window.CornArtPass = { version: VERSION, TEXTURES, paintTiles };
})();
