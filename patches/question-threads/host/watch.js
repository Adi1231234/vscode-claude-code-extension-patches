/* question-threads host: one watch on the questions folder and every
   session's folder under it, so an event the mod writes reaches the panel
   the moment it lands - a push, never a poll.

   Started when the first panel asks and closed by dispose() (a host module
   swapped in by patches/live-update lets the old copy go that way). A new
   event is a write and a rename, so its changes come in a burst; each
   session's is answered once, a moment after the burst. The ".cc-new" files
   written on the way are not events. If the folder cannot be watched,
   nothing breaks: the panel still gets what it asks for, only not what the
   mod writes meanwhile. */
globalThis.__ccQTWatch = (function () {
    var fs = require("fs");
    var NAME = /^(claude|adi)\.[0-9A-Za-z-]+\.json$/;
    var SETTLE_MS = 40;
    var watcher = null, onChange = null, timers = new Map();

    /* name is "<sid>/<side>.<id>.json", with either separator. */
    function heard(name) {
        var parts = String(name || "").split(/[\\/]/);
        if (parts.length !== 2 || !NAME.test(parts[1]) || !onChange) return;
        var sid = parts[0];
        clearTimeout(timers.get(sid));
        timers.set(sid, setTimeout(function () {
            timers.delete(sid);
            onChange(sid);
        }, SETTLE_MS));
    }

    function start(fn) {
        onChange = fn;
        if (watcher) return;
        var dir = globalThis.__ccQTFiles.folder();
        try {
            fs.mkdirSync(dir, { recursive: true });
            watcher = fs.watch(dir, { recursive: true }, function (_kind, name) { heard(name); });
            watcher.on("error", function (e) {
                console.error("[claude-code-patches] question-threads: the folder watch ended: " + (e && e.message || e));
                dispose();
            });
        } catch (e) {
            console.error("[claude-code-patches] question-threads: cannot watch " + dir + ": " + (e && e.message || e));
        }
    }

    function dispose() {
        if (watcher) { try { watcher.close(); } catch (e) {} }
        watcher = null;
        timers.forEach(clearTimeout);
        timers.clear();
    }

    return { start: start, dispose: dispose };
})();
