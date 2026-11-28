/* live-update, host: told by the system when apply.ps1 writes the extension.

   One watch per folder: the extension's own (extension.js), webview/
   (index.js, index.css, the patches' cc-panel.html) and cc-host/ (the host modules). apply.ps1 writes them
   one after another at the end of a run, so the decision waits until nothing
   has been written for SETTLE_MS and is then taken once (decide.js). The
   watches live as long as this host; they do not keep it running. */
globalThis.__ccLiveWatching = globalThis.__ccLiveWatching || (function () {
    var fs = require("fs"), path = require("path");
    var D = globalThis.__ccLiveDisk, log = globalThis.__ccLiveLog;
    var SETTLE_MS = 1500;
    var timer = null;

    function settle() {
        clearTimeout(timer);
        timer = setTimeout(function () {
            timer = null;
            try { globalThis.__ccLiveDecide(); } catch (e) { log("could not decide what changed: " + (e && e.stack || e)); }
        }, SETTLE_MS);
    }

    function watch(dir, wanted) {
        try {
            var w = fs.watch(dir, { persistent: false }, function (_kind, name) {
                if (name && wanted(String(name))) settle();
            });
            w.on("error", function () { try { w.close(); } catch (e) {} });
        } catch (e) {}   // not there: nothing in it to run
    }

    watch(D.dir, function (n) { return n === "extension.js"; });
    watch(path.join(D.dir, "webview"), function (n) { return n === "index.js" || n === "index.css" || n === "cc-panel.html"; });
    watch(path.join(D.dir, "cc-host"), function (n) { return /\.js$/.test(n); });
    return true;
})();
