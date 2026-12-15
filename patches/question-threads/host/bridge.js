/* question-threads host: the panels' line to the questions files.

   A panel says which session it shows (subscribe) and gets that session's
   questions back, then again whenever either file changes (host/watch.js).
   The person's own writes come the same way, each with a fresh id:
     { op: "open", id, title, text }        a question of the person's
     { op: "say", thread, id, text }        a message in a question
     { op: "status", thread, id, status }   marked done, or open again ("adi")
     { op: "told", ids }                    those reached Claude
   Every message is { type: "ccQT", sessionId, op, ... }; every answer is
   { type: "ccQTData", sessionId, threads, send } or { ..., error }.

   What is not told yet is sent into the chat by one panel only (send, the
   ids that panel is to send: host/senders.js), so two panels on one
   conversation never send it twice. */
globalThis.__ccQT = (function () {
    var F = globalThis.__ccQTFiles, senders = globalThis.__ccQTSenders;
    var panels = new Map();   // webview -> sid it shows
    var known = new WeakSet();
    var STATUS = { adi: true, done: true };

    function post(webview, msg) {
        try { Promise.resolve(webview.postMessage(msg)).catch(function () {}); } catch (e) {}
    }

    function snapshot(sid) {
        try { return { type: "ccQTData", sessionId: sid, threads: F.threads(sid) }; }
        catch (e) { return { type: "ccQTData", sessionId: sid, error: "the questions file could not be read: " + (e && e.message || e) }; }
    }

    function push(sid) {
        var shown = [];
        panels.forEach(function (s, webview) { if (s === sid) shown.push(webview); });
        if (!shown.length) return;
        var base = snapshot(sid);
        var plan = base.threads ? senders.plan(base.threads, shown) : new Map();
        shown.forEach(function (webview) {
            post(webview, Object.assign({}, base, base.threads ? { send: plan.get(webview) || [] } : {}));
        });
    }

    function follow(view, sid) {
        var webview = view.webview;
        panels.set(webview, sid);
        if (known.has(view)) return;
        known.add(view);
        view.onDidDispose(function () { panels.delete(webview); senders.gone(webview); });
    }

    function at() { return new Date().toISOString(); }
    function text(v) { return typeof v === "string" && v.trim() ? v : ""; }
    function add(sid, e) { return F.change(sid, function (list) { list.push(Object.assign({ at: at() }, e)); }); }

    function write(msg, webview) {
        var sid = msg.sessionId, id = typeof msg.id === "string" && msg.id ? msg.id : "";
        if (msg.op === "told" && Array.isArray(msg.ids)) {
            return F.change(sid, function (list) {
                var hit = false;
                list.forEach(function (e) { if (msg.ids.indexOf(e.id) >= 0 && !e.told) { e.told = true; hit = true; } });
                return hit;
            });
        }
        if (!id) return null;
        if (msg.op === "open" && text(msg.title) && text(msg.text)) {
            senders.mine(id, webview);
            return add(sid, { id: id, kind: "open", title: msg.title.trim(), text: msg.text, told: false });
        }
        if (typeof msg.thread !== "string") return null;
        if (msg.op === "say" && text(msg.text)) {
            senders.mine(id, webview);
            return add(sid, { id: id, kind: "msg", thread: msg.thread, text: msg.text, told: false });
        }
        if (msg.op === "status" && STATUS[msg.status]) return add(sid, { id: id, kind: "status", thread: msg.thread, status: msg.status });
        return null;
    }

    function handle(msg, view) {
        if (!msg || msg.type !== "ccQT" || !view || !view.webview) return false;
        if (!F.valid(msg.sessionId)) return true;
        globalThis.__ccQTWatch.start(push);
        if (msg.op === "subscribe") {
            follow(view, msg.sessionId);
            push(msg.sessionId);
            return true;
        }
        var w = write(msg, view.webview);
        if (w) w.then(function () { push(msg.sessionId); }, function (e) {
            post(view.webview, { type: "ccQTData", sessionId: msg.sessionId, error: "not saved: " + (e && e.message || e) });
        });
        return true;
    }

    return { handle: handle };
})();
