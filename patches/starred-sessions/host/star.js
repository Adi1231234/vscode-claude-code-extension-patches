/* The host half of starred sessions: it keeps the list (host/file.js), sends
   it to every panel, and applies a panel's star or unstar.

   A panel gets the list the first time it says anything to this host and
   each time its page starts, and again whenever the list changes. A change
   can come from another window, whose extension host is another process, so
   the folder is watched: the file is replaced by a rename, and a watch on the
   file itself would stop at the first one. */
globalThis.__ccStarHost = (function () {
    var fs = require("fs");
    var F = globalThis.__ccStarFile;
    var CH = "__ccstar";
    var views = new Set();
    var sent = null;
    var watcher = null;

    /* A webview that has gone throws or rejects; it is dropped then. */
    function post(wv, ids) {
        try {
            var p = wv.postMessage({ type: CH, op: "ids", ids: ids });
            if (p && typeof p.then === "function") p.then(null, function () { views.delete(wv); });
        } catch (e) {
            views.delete(wv);
        }
    }

    function broadcast(ids) {
        sent = JSON.stringify(ids);
        views.forEach(function (wv) { post(wv, ids); });
    }

    function watch() {
        try {
            fs.mkdirSync(F.dir, { recursive: true });
            watcher = fs.watch(F.dir, function (ev, name) {
                if (name && name !== F.name) return;
                var ids = F.read();
                if (JSON.stringify(ids) !== sent) broadcast(ids);
            });
            watcher.on("error", function () {});
        } catch (e) {
            watcher = null;
        }
    }

    /* A page starts with the app's own init request - the host reads it the
       same way to tell a page opened. A panel reloaded in place keeps its
       webview object, so a new object alone would miss it. */
    function pageStarted(msg) {
        return !!msg && msg.type === "request" && !!msg.request && msg.request.type === "init";
    }

    /* Every message of every chat surface passes here first; only ours is
       taken, the rest go on to the app. */
    function handle(msg, wv) {
        if (wv && typeof wv.postMessage === "function" && (!views.has(wv) || pageStarted(msg))) {
            views.add(wv);
            post(wv, F.read());
        }
        if (!msg || msg.type !== CH) return false;
        try {
            if (msg.op === "star" && typeof msg.id === "string") broadcast(F.change(msg.id, msg.on === true));
            else post(wv, F.read());
        } catch (e) {
            console.error("[claude-code-patches] starred sessions: " + (e && e.stack || e));
            post(wv, F.read());
        }
        return true;
    }

    watch();

    return {
        handle: handle,
        dispose: function () {
            if (watcher) watcher.close();
            views.clear();
        }
    };
})();
