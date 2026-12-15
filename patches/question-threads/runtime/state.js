/* question-threads: the session's questions as the host last sent them, and
   the count on the header button.

   State is a push. __ccSession hands us the session id and the line to the
   host (and both again when the conversation changes); we subscribe, and the
   host sends the questions now and whenever a file of theirs changes.
   onChange callbacks (the view, the delivery) run after each new list. The
   count is written through __ccDom, so an unchanged one is no mutation, and
   re-applied after the app re-renders the header. */
window.__ccQTState = window.__ccQTState || (function () {
    var state = { sid: null, store: null, threads: [], toSend: null, error: "", ready: false, asking: false };
    var subs = [];
    var link = window.__ccHostLink("ccQTData");

    function send(msg) {
        if (!state.sid) return false;
        msg.type = "ccQT";
        msg.sessionId = state.sid;
        return link.send(state.store, msg);
    }

    function waiting() {
        return state.threads.filter(function (t) { return t.state === "adi"; }).length;
    }

    function apply() {
        var dom = window.__ccDom, badge = document.getElementById("cc-qt-count");
        if (!badge || !dom) return;
        var n = waiting();
        dom.setText(badge, n ? String(n) : "");
        dom.toggle(badge, "cc-qt-count-none", !n);
    }

    function changed() {
        apply();
        subs.forEach(function (fn) { try { fn(state); } catch (e) {} });
    }

    function onSid(sid, store) {
        state.store = store || state.store;
        var next = sid || null;
        if (next !== state.sid) {
            state.sid = next;
            state.threads = [];
            state.toSend = null;
            state.error = "";
            state.ready = false;
            changed();
        }
        send({ op: "subscribe" });
    }

    /* The session id can be known before the line to the host is up. */
    function onConnection(_c, store) {
        state.store = store || state.store;
        send({ op: "subscribe" });
    }

    link.onData(function (d) {
        if (!d || d.sessionId !== state.sid) return;
        if (d.threads) { state.threads = d.threads; state.ready = true; }
        if (d.send) state.toSend = d.send;   // what this panel is to send (host/senders.js)
        state.error = d.error || "";
        changed();
    });

    /* Claude waits on the person in the chat (a permission, a question of
       its own): the view says so, since it covers that chat. */
    function onRequests(list) {
        var asking = Array.isArray(list) && list.length > 0;
        if (asking !== state.asking) { state.asking = asking; changed(); }
    }

    if (window.__ccSession) {
        window.__ccSession.on("sessionId", onSid);
        window.__ccSession.on("connection", onConnection);
        window.__ccSession.on("permissionRequests", onRequests);
    }
    if (window.__ccWatch) window.__ccWatch.on(apply);

    return {
        get: function () { return state; },
        thread: function (id) { return state.threads.filter(function (t) { return t.id === id; })[0] || null; },
        send: send,
        onChange: function (fn) { subs.push(fn); }
    };
})();
