/**
 * Safe replacement for the `setimmediate` polyfill bundled transitively by
 * docx/jszip/mammoth. The upstream polyfill calls `new Function("" + cb)`
 * for string callbacks, which introduces a dynamic-code-execution sink into
 * the shipped extension bundle. We never pass string callbacks, so a plain
 * setTimeout-based shim is behaviourally equivalent for our use and removes
 * the sink. Installed via a Vite resolve.alias at build time.
 */
(function (global) {
  "use strict";
  if (typeof global.setImmediate !== "function") {
    global.setImmediate = function (fn) {
      if (typeof fn !== "function") return 0; // never eval strings
      var args = Array.prototype.slice.call(arguments, 1);
      return setTimeout(function () { fn.apply(undefined, args); }, 0);
    };
  }
  if (typeof global.clearImmediate !== "function") {
    global.clearImmediate = function (handle) { clearTimeout(handle); };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

if (typeof module !== "undefined" && module.exports) {
  module.exports = globalThis.setImmediate;
}
