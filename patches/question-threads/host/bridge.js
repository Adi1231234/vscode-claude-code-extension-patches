/* question-threads host: the panels' line to the questions' event files.

   A panel says which session it shows (subscribe), or that it shows it no
   more (leave), and gets that session's questions back, then again whenever
   an event of it lands (host/watch.js). The person's own writes come the
   same way, each with the id its event file is named by:
     { op: "open", id, title, text, hold? } a question of the person's
     { op: "say", thread, id, text, hold? } a message in a question
     { op: "status", thread, id, status }   marked done, or open again ("adi")
     { op: "send", id, ids }                held ones the person sends now
     { op: "told", id, ids }                those reached Claude
   Every message is { type: "ccQT", sessionId, op, ... }; every answer is
   { type: "ccQTData", sessionId, threads, send }, and each write is answered
   to the panel that asked, after the questions with it: { saved: id }, or
   { failed: id, error }. A write asked again with the same id changes
   nothing and is answered as saved, so a panel may ask until it hears.

   What is not told yet, and not held, is sent into the chat by one panel only (send, the
   ids that panel is to send: host/senders.js), so two panels on one
   conversation never send it twice; when a sender's lease runs out, one
   timer asks again then. Reads are async, so a slower read can
   finish after a newer one: only the newest read of a session is posted. */
globalThis.__ccQT = (function () {
    var F = globalThis.__ccQTFiles, senders = globalThis.__ccQTSenders;
    var panels = new Map();   // webview -> sid it shows
    var reads = new Map();    // sid -> number of its newest read
    var leases = new Map();   // sid -> the one-shot timer for its next lease end
    var known = new WeakSet();
    var STATUS = { adi: true, done: true };

    function post(webview, msg) {
        try { Promise.resolve(webview.postMessage(msg)).catch(function () {}); } catch (e) {}
    }

    function showing(sid) {
        var shown = [];
        panels.forEach(function (s, webview) { if (s === sid) shown.push(webview); });
        return shown;
    }

    /* Resolves once the newest list is posted (or there is no panel for it). */
    function push(sid) {
        if (!showing(sid).length) return Promise.resolve();
        var n = (reads.get(sid) || 0) + 1;
        reads.set(sid, n);
        return F.threads(sid).then(function (threads) {
            var shown = showing(sid);
            if (reads.get(sid) !== n || !shown.length) return;
            var plan = senders.plan(threads, shown);
            shown.forEach(function (w) { post(w, { type: "ccQTData", sessionId: sid, threads: threads, send: plan.send.get(w) || [] }); });
            clearTimeout(leases.get(sid));
            leases.delete(sid);
            if (plan.due) leases.set(sid, setTimeout(function () { leases.delete(sid); push(sid); }, plan.due));
        }, function (e) {
            if (reads.get(sid) !== n) return;
            var msg = { type: "ccQTData", sessionId: sid, error: "the questions could not be read: " + (e && e.message || e) };
            showing(sid).forEach(function (w) { post(w, msg); });
        });
    }

    function follow(view, sid) {
        var webview = view.webview;
        panels.set(webview, sid);
        if (known.has(view)) return;
        known.add(view);
        view.onDidDispose(function () { panels.delete(webview); senders.gone(webview); });
    }

    function text(v) { return typeof v === "string" && v.trim() ? v : ""; }

    /* An id names a file, so only one that looks like one does. */
    var ID = /^[0-9A-Za-z-]{1,80}$/;

    function ids(list) {
        return Array.isArray(list) && list.length > 0 && list.every(function (x) { return typeof x === "string" && ID.test(x); });
    }

    function held(msg, e) {
        if (msg.hold === true) e.hold = true;
        return e;
    }

    /* The event a write asks for, or null when it is not one. */
    function wanted(msg) {
        var id = typeof msg.id === "string" && ID.test(msg.id) ? msg.id : "";
        if (!id) return null;
        if (msg.op === "told" || msg.op === "send") return ids(msg.ids) ? { id: id, kind: msg.op, ids: msg.ids } : null;
        if (msg.op === "open") return text(msg.title) && text(msg.text) ? held(msg, { id: id, kind: "open", title: msg.title.trim(), text: msg.text }) : null;
        if (typeof msg.thread !== "string") return null;
        if (msg.op === "say") return text(msg.text) ? held(msg, { id: id, kind: "msg", thread: msg.thread, text: msg.text }) : null;
        if (msg.op === "status") return STATUS[msg.status] ? { id: id, kind: "status", thread: msg.thread, status: msg.status } : null;
        return null;
    }

    function write(msg, webview) {
        var e = wanted(msg), sid = msg.sessionId;
        if (!e) {
            if (typeof msg.id === "string") post(webview, { type: "ccQTData", sessionId: sid, failed: msg.id, error: "not saved: not a write the host knows" });
            return;
        }
        (e.kind === "send" ? e.ids : e.kind === "open" || e.kind === "msg" ? [e.id] : [])
            .forEach(function (x) { senders.mine(x, webview); });   // the panel that sends them
        F.add(sid, e).then(function () {
            return push(sid).catch(function () {}).then(function () {
                post(webview, { type: "ccQTData", sessionId: sid, saved: e.id });
            });
        }, function (err) {
            post(webview, { type: "ccQTData", sessionId: sid, failed: e.id, error: "not saved: " + (err && err.message || err) });
        });
    }

    function handle(msg, view) {
        if (!msg || msg.type !== "ccQT" || !view || !view.webview) return false;
        if (!F.valid(msg.sessionId)) return true;
        globalThis.__ccQTWatch.start(push);
        if (msg.op === "subscribe") { follow(view, msg.sessionId); push(msg.sessionId); }
        else if (msg.op === "leave") { if (panels.get(view.webview) === msg.sessionId) { panels.delete(view.webview); senders.gone(view.webview); } }
        else write(msg, view.webview);
        return true;
    }

    function dispose() {
        leases.forEach(clearTimeout);
        leases.clear();
    }

    return { handle: handle, dispose: dispose };
})();
