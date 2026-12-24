// v0.188.4 test — Leader video.
//
// Midjourney Animate clips of the Leader poses (attack, cast) and of the Legendary card painting,
// re-encoded to small WebM (assets/art/leaders/video/<id>_<kind>.webm). When the test is on:
//   - battle close-ups play the attack or cast clip over the still pose as the Leader strikes;
//   - the deckbuilder's living Legendary Leader card plays its clips in place of the still stages.
// Only Leaders with clips change (the test: Emperor Darius and Ondine). Off by default.
// ?leadervideo=on / ?leadervideo=off in the address turns it on or off and remembers it.
// Nothing plays for players who ask their system for reduced motion, or where WebM can't play.
(() => {
  "use strict";
  const VERSION = "0.188.4";
  const KEY = "cornLeaderVideo";
  const CLIPS = {
    humanum_darius: ["attack", "cast"],
    nereid_ondine: ["attack", "cast", "portrait"]
  };
  try {
    const q = new URLSearchParams(location.search).get("leadervideo");
    if (q === "on" || q === "off") localStorage.setItem(KEY, q);
  } catch {}
  const canPlay = (() => { try { return !!document.createElement("video").canPlayType?.("video/webm"); } catch { return false; } })();
  const reduce = () => { try { return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
  const on = () => { try { return localStorage.getItem(KEY) === "on" && canPlay && !reduce(); } catch { return false; } };
  const src = (id, kind) => (on() && CLIPS[id]?.includes(kind) ? `assets/art/leaders/video/${id}_${kind}.webm` : "");
  const set = (v) => { try { localStorage.setItem(KEY, v ? "on" : "off"); } catch {} };
  window.CornLeaderVideo = { version: VERSION, on, src, set, CLIPS };
})();
