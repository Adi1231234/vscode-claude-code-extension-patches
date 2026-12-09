/* The created-files thread's end of its link to the extension host's thread
   (host/main/worker.js is the other end). Everything in host/ but host/main/ runs
   on this thread, so no chat's files, however many, can hold up the extension
   host, which every extension of the window shares.

   In: a panel's message ("msg", the panel by number), a panel gone ("gone"), and
   the answer to something only the editor can do ("acted"). Out: a message for a
   panel ("post") and a request to the editor ("act": reveal, copy, trash). */
globalThis.__ccCFPort = globalThis.__ccCFPort || (function () {
    var port = require("worker_threads").parentPort;
    var views = new Map(), calls = new Map(), next = 0;

    /* What live.js holds for a panel: one object per panel, so it can key state by
       it, with post(msg) to send it a message. */
    function viewOf(n) {
        var v = views.get(n);
        if (!v) views.set(n, (v = { post: function (msg) { port.postMessage({ kind: "post", view: n, msg: msg }); } }));
        return v;
    }

    /* What the editor answered: a value, or a rejection. */
    function ask(fn, arg) {
        return new Promise(function (resolve, reject) {
            var id = ++next;
            calls.set(id, { resolve: resolve, reject: reject });
            port.postMessage({ kind: "act", call: id, fn: fn, arg: arg });
        });
    }

    function settle(m) {
        var c = calls.get(m.call);
        if (!c) return;
        calls.delete(m.call);
        if (m.error) c.reject(new Error(m.error)); else c.resolve(m.result);
    }

    /* On the extension host's thread a rejection nobody handled was only logged; on
       a thread of its own Node ends the thread for it. Logged here as there, in the
       extension host's log (host/main/worker.js). */
    process.on("unhandledRejection", function (e) {
        port.postMessage({ kind: "log", text: "unhandled rejection: " + (e && e.stack || e) });
    });

    port.on("message", function (m) {
        var live = globalThis.__ccCFLive;   // defined by the time a message comes: the files load in one go
        if (m.kind === "msg") live.handle(m.msg, viewOf(m.view));
        else if (m.kind === "gone") {
            var v = views.get(m.view);
            views.delete(m.view);
            if (v) live.leave(v);
        } else if (m.kind === "acted") settle(m);
    });

    return { ask: ask };
})();
