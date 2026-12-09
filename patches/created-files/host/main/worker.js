/* The created-files thread: everything in host/ but host/main/ runs there, never
   on the extension host's thread, which every extension of the window shares.
   Measured 2026-12-09: on that shared thread,
   one chat's 3 GB ledger (10.5 million paths) kept the extension host from
   answering for 40 minutes and more at a time, and every Claude panel of the
   window said "Claude Code stopped responding in this tab".

   The thread's code is host/ as one text, put here by patch.ps1 (base64, so no
   character of it needs escaping). It starts when a panel first asks, and starts
   again after it ends by itself (out of memory, say), later each time it ends
   soon after starting. Each end is written to the extension host's log. */
globalThis.__ccCFWorker = globalThis.__ccCFWorker || (function () {
    var SOURCE = Buffer.from("__CF_WORKER_SOURCE__", "base64").toString("utf8");
    var FIRST_DELAY_MS = 1000, MAX_DELAY_MS = 5 * 60000, STEADY_MS = 10 * 60000;
    var worker = null, timer = null, ended = false, started = 0, delay = FIRST_DELAY_MS;
    var onMessage = function () {}, onRestart = function () {};

    function log(text) { console.error("[claude-code-patches] created-files thread: " + text); }

    function start() {
        var W = require("worker_threads").Worker;
        var w = new W(SOURCE, { eval: true });
        started = Date.now();
        /* An answer goes to the thread that asked or nowhere: a new thread numbers
           its requests from 1 again, and must not take an old thread's answer. */
        function reply(x) { if (worker === w) w.postMessage(x); }
        w.on("message", function (m) {
            if (m.kind === "log") log(m.text);
            else if (worker === w) onMessage(m, reply);
        });
        w.on("error", function (e) { log("failed: " + (e && e.stack || e)); });
        w.on("exit", function (code) { if (worker === w) lost(code); });
        w.unref();
        return w;
    }

    function lost(code) {
        worker = null;
        if (ended) return;
        if (Date.now() - started > STEADY_MS) delay = FIRST_DELAY_MS;
        log("ended with code " + code + ", starting again in " + delay + " ms");
        timer = setTimeout(function () {
            timer = null;
            if (ended) return;
            worker = start();
            onRestart();
        }, delay);
        delay = Math.min(delay * 2, MAX_DELAY_MS);
    }

    return {
        /* message(m, reply) for each message of the thread, reply(x) answering that
           thread; restart() once a new thread runs. */
        connect: function (message, restart) { onMessage = message; onRestart = restart; },
        /* Starts the thread unless it runs or waits to start again. */
        wake: function () { if (!worker && !timer && !ended) worker = start(); },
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
