/* live-update, host: told by the system when apply.ps1 writes the extension.

   One watch per folder: the extension's own (extension.js), webview/
   (index.js, index.css) and cc-host/ (the host modules). apply.ps1 writes them
   one after another at the end of a run, so the decision waits until nothing
   has been written for SETTLE_MS and is then taken once (decide.js). */
globalThis.__ccLiveWatch = globalThis.__ccLiveWatch || (function () {
    var fs = require("fs"), path = require("path");
    var D = globalThis.__ccLiveDisk, log = globalThis.__ccLiveLog;
    var SETTLE_MS = 1500;
    var timer = null, watchers = [];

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
            watchers.push(w);
        } catch (e) {}   // not there: nothing in it to run
    }

    watch(D.dir, function (n) { return n === "extension.js"; });
    watch(path.join(D.dir, "webview"), function (n) { return n === "index.js" || n === "index.css"; });
    watch(path.join(D.dir, "cc-host"), function (n) { return /\.js$/.test(n); });

    function stop() {
        clearTimeout(timer);
        watchers.forEach(function (w) { try { w.close(); } catch (e) {} });
        watchers = [];
    }

    return { stop: stop };
})();
