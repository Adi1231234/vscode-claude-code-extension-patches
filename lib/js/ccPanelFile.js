/* CCPANELFILE */
/* Shared host runtime: the patches' panel scripts, read from disk for every
   panel the host builds (lib/PanelScripts.ps1).

   They used to be written into the HTML template inside extension.js, which
   the extension host loads once, when the window starts. webview/index.js is
   read from disk whenever a panel opens. So a window left open across an
   apply.ps1 run built new panels from two runs: the old panel scripts and the
   new index.js. Measured 2026-11-29: the old scripts' copy of lib/js/ccPlace.js
   ("the first copy wins") had no body(), the new index.js called it, and the
   panel showed "Something went wrong". Read here, beside index.js and written
   by the same run, a panel always gets the two from one run.

   The read is cached by size and write time: a panel build asks every time. */
globalThis.__ccPanelFile = globalThis.__ccPanelFile || (function () {
    var fs = require("fs"), path = require("path");
    var file = path.join(__dirname, "webview", "cc-panel.html");
    var NONCE = 'nonce="__NONCE__"';
    var cache = { key: null, text: "" };

    function read() {
        var s;
        try { s = fs.statSync(file); } catch (e) { return ""; }
        var key = s.size + ":" + s.mtimeMs;
        if (key === cache.key) return cache.text;
        try { cache = { key: key, text: fs.readFileSync(file, "utf8") }; } catch (e) {}
        return cache.text;
    }

    return function panelScripts(nonce) {
        return read().split(NONCE).join('nonce="' + nonce + '"');
    };
})();
