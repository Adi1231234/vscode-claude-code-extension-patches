/* question-threads: the session's questions as the host last sent them, and
   the count on the header button.

   State is a push. __ccSession hands us the session id and the line to the
   host (and both again when the conversation changes); we subscribe, and the
   host sends the questions now and whenever an event of theirs lands. Moving
   to another conversation, the panel first leaves the one it showed, so the
   host stops counting it among that one's senders (host/senders.js).
   onChange callbacks (the view, the delivery) run after each new list;
   onResult ones with the host's answer to each write of ours, (id, "") when
   it was saved and (id, why) when it was not - for whichever conversation it
   was, since a write can be answered after the panel moved on. The count is written
   through __ccDom, so an unchanged one is no mutation, and re-applied after
   the app re-renders the header. */
window.__ccQTState = window.__ccQTState || (function () {
    var state = { sid: null, store: null, threads: [], toSend: null, error: "", ready: false, asking: false };
    var subs = [], resultSubs = [];
    var link = window.__ccHostLink("ccQTData");

    /* msg.sessionId, when given, is the session it is about (a "told" for a
       send that began before a switch); else the one shown now. */
    function send(msg) {
        msg.type = "ccQT";
        msg.sessionId = msg.sessionId || state.sid;
        return !!msg.sessionId && link.send(state.store, msg);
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

    function each(list, args) {
        list.forEach(function (fn) { try { fn.apply(null, args); } catch (e) {} });
    }

    function changed() {
        apply();
        each(subs, [state]);
    }

    function onSid(sid, store) {
        state.store = store || state.store;
        var next = sid || null;
        if (next !== state.sid) {
            if (state.sid) send({ op: "leave" });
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
        if (!d) return;
        if (d.saved !== undefined) { each(resultSubs, [String(d.saved), ""]); return; }
        if (d.failed !== undefined) { each(resultSubs, [String(d.failed), d.error || "not saved"]); return; }
        if (d.sessionId !== state.sid) return;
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
        onChange: function (fn) { subs.push(fn); },
        onResult: function (fn) { resultSubs.push(fn); }
    };
})();
