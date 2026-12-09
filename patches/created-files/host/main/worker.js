/* The created-files thread: everything in host/ but host/main/ runs there, never
   on the extension host's thread, which every extension of the window shares.
   Measured 2026-12-09: on that shared thread,
   one chat's 3 GB ledger (10.5 million paths) kept the extension host from
   answering for 40 minutes and more at a time, and every Claude panel of the
   window said "Claude Code stopped responding in this tab".

   The thread's code is host/ as one text, put here by patch.ps1 (base64, so no
   character of it needs escaping). It starts when a panel first asks, and starts
   again after it ends by itself, later each time it ends soon after starting. Out
   of memory is the exception: the same chats would fill it again, so it starts
   again only when a panel next asks. Each end is written to the extension host's
   log.

   Its heap has a limit of its own, HEAP_MB. Every thread of the extension host
   draws on one pool of about 3.2 GB (V8's shared pointer cage in Electron,
   measured 2026-12-09), so a thread with no limit can fill it and end the whole
   extension host; with one, running out ends only this thread. The 3 GB ledger
   above peaks at 1.7 GB while read and holds 0.9 GB once read; the rest of the
   pool stays for every other extension (150-370 MB each in the hosts measured). */
globalThis.__ccCFWorker = globalThis.__ccCFWorker || (function () {
    var SOURCE = Buffer.from("__CF_WORKER_SOURCE__", "base64").toString("utf8");
    var HEAP_MB = 2560;
    var FIRST_DELAY_MS = 1000, MAX_DELAY_MS = 5 * 60000, STEADY_MS = 10 * 60000;
    var worker = null, timer = null, ended = false, upToDate = true, started = 0, delay = FIRST_DELAY_MS;
    var onMessage = function () {}, onRestart = function () {};

    function log(text) { console.error("[claude-code-patches] created-files thread: " + text); }

    function start() {
        var W = require("worker_threads").Worker;
        var w = new W(SOURCE, { eval: true, resourceLimits: { maxOldGenerationSizeMb: HEAP_MB } }), full = false;
        started = Date.now();
        /* An answer goes to the thread that asked or nowhere: a new thread numbers
           its requests from 1 again, and must not take an old thread's answer. */
        function reply(x) { if (worker === w) w.postMessage(x); }
        w.on("message", function (m) {
            if (m.kind === "log") log(m.text);
            else if (worker === w) onMessage(m, reply);
        });
        w.on("error", function (e) {
            full = full || (e && e.code) === "ERR_WORKER_OUT_OF_MEMORY";
            log("failed: " + (e && e.stack || e));
        });
        w.on("exit", function (code) { if (worker === w) lost(code, full); });
        w.unref();
        return w;
    }

    /* Starts a thread; a new one after the first is told what the panels said
       (onRestart). One that cannot even be made is tried again, later each time. */
    function launch() {
        try { worker = start(); }
        catch (e) { log("could not start: " + (e && e.stack || e)); retry(); return; }
        if (!upToDate) onRestart();
        upToDate = true;
    }

    function retry() {
        upToDate = false;
        log("starting again in " + delay + " ms");
        timer = setTimeout(function () { timer = null; if (!ended) launch(); }, delay);
        delay = Math.min(delay * 2, MAX_DELAY_MS);
    }

    function lost(code, full) {
        worker = null;
        if (ended) return;
        log("ended with code " + code + (full ? ", out of memory" : ""));
        if (full) { upToDate = false; return; }   // wake() starts it, when a panel asks
        if (Date.now() - started > STEADY_MS) delay = FIRST_DELAY_MS;
        retry();
    }

    return {
        /* message(m, reply) for each message of the thread, reply(x) answering that
           thread; restart() once a new thread runs. */
        connect: function (message, restart) { onMessage = message; onRestart = restart; },
        /* Starts the thread unless it runs or waits to start again. */
        wake: function () { if (!worker && !timer && !ended) launch(); },
        /* Dropped while no thread runs: a new one is told what it needs (onRestart). */
        send: function (m) { if (worker) worker.postMessage(m); },
        /* This copy is being replaced (lib/js/ccHostModules.js): the thread goes with
           it, and the panels then reload and ask the new one. */
        dispose: function () {
            ended = true;
            if (timer) clearTimeout(timer);
            timer = null;
            var w = worker;
            worker = null;
            if (w) w.terminate();
        }
    };
})();
