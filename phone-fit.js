// v0.158.9 — phones (playtest: "phones display the game as just a black screen").
//
// Under 900px wide the old stacked layout took over: an empty full-height #app sat above the
// game and the page couldn't scroll, so a phone showed only black. Now:
//   - a phone held sideways gets the desktop board-first layout, scaled to fit the screen
//     (the viewport is widened so the layout sees at least 1000x620);
//   - a phone held upright plays the setup screen as before, and once a match is on screen
//     asks to be turned sideways ("Play anyway" keeps the stacked layout, which now scrolls);
//   - the stacked layout itself no longer hides the game below an empty screen.
// Loaded in <head>, before the layout scripts measure the window.
(function () {
  "use strict";
  var meta = document.querySelector('meta[name="viewport"]');
  var DEFAULT = "width=device-width, initial-scale=1";
  var dismissed = false;

  function dims() {
    var w = window.screen.width, h = window.screen.height;
    return { long: Math.max(w, h), short: Math.min(w, h) };
  }
  function isPhone() {
    return dims().short < 600 && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
  }
  function isLandscape() {
    return window.matchMedia ? window.matchMedia("(orientation: landscape)").matches : window.innerWidth > window.innerHeight;
  }

  function fit() {
    if (!meta) return;
    var phone = isPhone();
    var landscape = isLandscape();
    if (phone && landscape) {
      var d = dims();
      var width = Math.max(1000, Math.ceil(620 * d.long / d.short));
      meta.setAttribute("content", "width=" + width + ", viewport-fit=cover");
    } else {
      meta.setAttribute("content", DEFAULT);
    }
    var root = document.documentElement;
    root.classList.toggle("cg-phone", phone);
    root.classList.toggle("cg-phone-landscape", phone && landscape);
    root.classList.toggle("cg-phone-portrait", phone && !landscape);
    // Layout scripts listen for resize; nudge them after the viewport changes.
    setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 60);
  }

  function matchOnScreen() {
    var setup = document.getElementById("setupScreen");
    if (!setup) return !!document.getElementById("boardSvg");
    var cs = window.getComputedStyle(setup);
    return setup.hidden || cs.display === "none" || cs.visibility === "hidden" || setup.getBoundingClientRect().height === 0;
  }

  function ensurePrompt() {
    var el = document.getElementById("cgRotatePrompt");
    if (el || !document.body) return el;
    el = document.createElement("div");
    el.id = "cgRotatePrompt";
    el.innerHTML = '<div class="cg-rotate-card"><div class="cg-rotate-icon">&#x21BB;</div>' +
      "<b>Turn your phone sideways</b><p>The board needs the width. Held sideways, the full game fits your screen.</p>" +
      '<button type="button">Play anyway</button></div>';
    el.querySelector("button").addEventListener("click", function () { dismissed = true; update(); });
    document.body.appendChild(el);
    return el;
  }

  function update() {
    var el = ensurePrompt();
    if (!el) return;
    var show = !dismissed && document.documentElement.classList.contains("cg-phone-portrait") && matchOnScreen();
    el.style.display = show ? "flex" : "none";
  }

  var style = document.createElement("style");
  style.id = "cgPhoneFitStyles";
  style.textContent =
    "@media (max-width: 900px) {" +
    "  html, body.cg77-layout-reset { overflow-y: auto !important; height: auto !important; }" +
    "  body.cg77-layout-reset #app { min-height: 0 !important; height: auto !important; }" +
    "}" +
    "body > p { display: none !important; }" +
    "#cgRotatePrompt { position: fixed; inset: 0; z-index: 10000; display: none; align-items: center; justify-content: center;" +
    "  background: rgba(8, 7, 5, .94); padding: 24px; }" +
    "#cgRotatePrompt .cg-rotate-card { max-width: 300px; text-align: center; color: #f3e6c4; font: 15px/1.4 system-ui, sans-serif;" +
    "  border: 1px solid #c9a24a; border-radius: 14px; padding: 22px 18px; background: #1d170c; }" +
    "#cgRotatePrompt .cg-rotate-icon { font-size: 44px; color: #f0d182; margin-bottom: 6px; }" +
    "#cgRotatePrompt b { font-size: 19px; color: #f0d182; }" +
    "#cgRotatePrompt p { margin: 8px 0 16px; color: #d9caa5; }" +
    "#cgRotatePrompt button { font: 600 14px system-ui, sans-serif; padding: 8px 16px; border-radius: 8px;" +
    "  border: 1px solid #c9a24a; background: #3a2c10; color: #f3e6c4; }";
  document.head.appendChild(style);

  fit();
  window.addEventListener("orientationchange", function () { setTimeout(fit, 150); });
  window.addEventListener("resize", function () {
    var want = isPhone() && isLandscape();
    if (want !== document.documentElement.classList.contains("cg-phone-landscape")) fit();
  });
  setInterval(update, 800);
  window.CornPhoneFit = { version: "0.158.9", fit: fit, update: update };
})();
