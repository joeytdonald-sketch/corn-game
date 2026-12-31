// v0.188.5 — Leader video (tested in v0.188.4 with Darius and Ondine; now all 12 Leaders in use).
//
// Midjourney Animate clips of each Leader's poses (attack, cast) and of their Legendary card painting,
// re-encoded to small WebM (assets/art/leaders/video/<id>_<kind>.webm):
//   - battle close-ups play the attack or cast clip over the still pose as the Leader strikes;
//   - the deckbuilder's living Legendary Leader card plays its clips in place of the still stages.
// On by default. ?leadervideo=off in the address turns it off (remembered); ?leadervideo=on turns it back on.
// Nothing plays for players who ask their system for reduced motion, or where WebM can't play.
(() => {
  "use strict";
  const VERSION = "0.217.1";
  const KEY = "cornLeaderVideo";
  const ALL = ["attack", "cast", "portrait"];
  const CLIPS = Object.fromEntries(["humanum_darius", "humanum_seraphine", "elphin_oakheart", "elphin_nyxa", "nereid_leader", "nereid_ondine",
    "daemon_malgrith", "daemon_karzul", "sylph_zephyra", "sylph_voltaris", "dune_sehkara", "dune_yusef", "dwarf_motsognir", "dwarf_skidbladnir"].map((id) => [id, ALL])); // Magda: paintings only since v0.216, until her new look is animated
  try {
    const q = new URLSearchParams(location.search).get("leadervideo");
    if (q === "on" || q === "off") localStorage.setItem(KEY, q);
  } catch {}
  const canPlay = (() => { try { return !!document.createElement("video").canPlayType?.("video/webm"); } catch { return false; } })();
  const reduce = () => { try { return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const on = () => { try { return localStorage.getItem(KEY) !== "off" && canPlay && !reduce(); } catch { return false; } };
  const src = (id, kind) => (on() && CLIPS[id]?.includes(kind) ? `assets/art/leaders/video/${id}_${kind}.webm?v=${VERSION}` : "");
  const set = (v) => { try { localStorage.setItem(KEY, v ? "on" : "off"); } catch {} };
  // v0.189.5: every Legendary card's painting loops (assets/art/cards_anim/<id>.webm), and the Scarecrow
  // King's three road questions each have a lantern loop (assets/harvest/cast_scarecrow_<key>.webm).
  const CARDS = new Set(window.CORN_RARITY_LISTS?.legendary || []);
  const card = (id) => (on() && CARDS.has(id) ? `assets/art/cards_anim/${id}.webm?v=${VERSION}` : "");
  const road = (key) => (on() && ["fear", "stand", "grow"].includes(key) ? `assets/harvest/cast_scarecrow_${key}.webm?v=${VERSION}` : "");
  // v0.189.6: each boss's intro slide loops (assets/harvest/hr_boss_<id>.webm), and so do the road
  // portraits (assets/harvest/<cast file>.webm).
  const BOSS = new Set(["scarecrow", "bell", "tyrant", "mother"]);
  const CAST = new Set(["cast_witch", "cast_tinker", "cast_rival", "cast_scout", "cast_peddler", "cast_rival_angry", "cast_witch_pleased", "cast_tinker_pleased", "cast_rival_pleased", "cast_scout_pleased"]);
  const boss = (id) => (on() && BOSS.has(id) ? `assets/harvest/hr_boss_${id}.webm?v=${VERSION}` : "");
  const cast = (file) => (on() && CAST.has(file) ? `assets/harvest/${file}.webm?v=${VERSION}` : "");
  window.CornLeaderVideo = { version: VERSION, on, src, set, CLIPS, card, road, boss, cast };
})();
