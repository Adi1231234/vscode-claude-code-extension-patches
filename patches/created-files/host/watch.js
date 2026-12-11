/* A watch on one folder, made to survive the folder being removed.

   The recorder's own folder (status.js) is made here, so the watch can attach
   before the recorder's first run. The state folder (stateFiles.js) is not: only a
   folder an administrator owns is used there, so until the recorder makes it the
   nearest folder above it that exists is watched, and the folder is watched once
   it appears. When a watched folder is removed Windows raises no error: the watch
   reports its own full path, thousands of times a second, until it is closed. The
   folder stays half-deleted until then, so the new watch has to wait a moment. */
globalThis.__ccCFWatch = globalThis.__ccCFWatch || (function () {
    var fs = require("fs");
    var path = require("path");
    var REARM_MS = 400, REARM_TRIES = 5;

    function nearestThere(dir) {
        for (var d = path.dirname(dir); ; d = path.dirname(d)) {
            if (fs.existsSync(d)) return d;
            if (path.dirname(d) === d) return null;
        }
    }

    /* onName(name) for each change in the folder; onBack() once a removed folder is
       watched again, or a missing one (create: false) appeared. */
    function folder(dir, onName, onBack, opts) {
        var create = !(opts && opts.create === false);
        var watcher = null, rearming = null;

        function close() {
            if (watcher) { try { watcher.close(); } catch (e) {} }
            watcher = null;
        }

        /* Until the folder is there: a watch on the folder above it, for its arrival. */
        function awaitIt() {
            var above = nearestThere(dir);
            if (!above) return;
            watcher = fs.watch(above, function () {
                if (!fs.existsSync(dir)) {   // a folder between them came first: watch that one
                    if (nearestThere(dir) !== above) { close(); awaitIt(); }
                    return;
                }
                close();
                arm();
                if (watcher) onBack();
            });
            watcher.on("error", function () { rearm(REARM_TRIES); });
        }

        function arm() {
            try {
                if (create) fs.mkdirSync(dir, { recursive: true });
                else if (!fs.existsSync(dir)) return awaitIt();
                watcher = fs.watch(dir, function (_evt, name) {
                    if (name && name.indexOf("\\\\?\\") === 0) rearm(REARM_TRIES);
                    else if (name) onName(name);
                });
                watcher.on("error", function () { rearm(REARM_TRIES); });
            } catch (e) { close(); }
        }

        function rearm(tries) {
            close();
            if (rearming) return;
            rearming = setTimeout(function () {
                rearming = null;
                arm();
                if (watcher) onBack();
                else if (tries > 1) rearm(tries - 1);
            }, REARM_MS);
        }

        return {
            ensure: function () { if (!watcher && !rearming) arm(); },
            stop: function () {
                if (rearming) clearTimeout(rearming);
                rearming = null;
                close();
            }
        };
    }

    return { folder: folder };
})();
