// v0.148.5: the last script on the page. Ends the loading phase: one full
// redraw instead of one per add-on patch, then the loading screen goes away.
(function () {
  "use strict";
  window.CornBoot?.finish?.();
})();
