/* question-threads: what the person writes, saved and handed to Claude.

   A question or a message is saved first (the host writes it as an event,
   not yet told), then sent into the chat as an ordinary message from the
   person, "[Question n: title]" and the text, through the session's own
   send - the one the app's message box and the prompt queue use. Sent while
   Claude works, it reaches Claude at its next step, as a message typed then
   does. It never cancels a question of Claude's waiting in the chat
   (cancelParkedDialogs: false - a send from the box does cancel one). Once
   the send went through, the message is owed a told event (owed.js), for
   the session the send was for even if the panel has moved on since.

   say/open/status resolve once the host answers that the event is saved,
   and reject with why when it was not, so a caller keeps what was typed
   until then. The host says which panel sends what (state.toSend,
   host/senders.js), so two panels on one conversation never both send it.
   Something never sent (the panel closed, the editor or the computer
   restarted, no Claude running) stays not told and is handed to a panel the
   next time that conversation is open. One send at a time per message; a
   failure stays not sent, says why, and is tried again on the next change. */
window.__ccQTDeliver = window.__ccQTDeliver || (function () {
    var S = window.__ccQTState, D = window.__ccQTDerive, O = window.__ccQTOwed;
    var SAVE_MS = 10000;
    var tried = new Set(), saving = new Map(), problem = "";

    function session() {
        var s = S.get().store;
        return s && typeof s.send === "function" && s.connection && s.connection.value ? s : null;
    }

    async function hand(t, m) {
        var s = session(), sid = S.get().sid;
        if (!s || tried.has(m.id) || O.has(m.id)) return;
        tried.add(m.id);
        try {
            await s.send(D.prompt(t, m), [], false, undefined, { cancelParkedDialogs: false });
            problem = "";
            O.owe(m.id, sid);
        } catch (e) {
            tried.delete(m.id);
            problem = "Not sent to Claude: " + (e && e.message || e);
        }
    }

    /* Every message of the person's this panel is to send now. */
    function pending(state) {
        var mine = state.toSend;
        if (!mine || !mine.length) return;
        state.threads.forEach(function (t) {
            t.messages.forEach(function (m) {
                if (m.from === "adi" && !m.told && mine.indexOf(m.id) >= 0) hand(t, m);
            });
        });
    }

    function settle(id, error) {
        var w = saving.get(id);
        if (!w) return;
        saving.delete(id);
        clearTimeout(w.timer);
        if (error) w.reject(new Error(error)); else w.resolve(id);
    }

    function save(msg) {
        msg.id = crypto.randomUUID();
        if (!S.send(msg)) return Promise.reject(new Error("Not saved: this conversation has not started yet, or the panel has no line to the editor."));
        return new Promise(function (resolve, reject) {
            var timer = setTimeout(function () { settle(msg.id, "Not saved: the editor did not answer."); }, SAVE_MS);
            saving.set(msg.id, { resolve: resolve, reject: reject, timer: timer });
        });
    }

    function filled(v) { return String(v || "").trim(); }

    function say(thread, text) { return save({ op: "say", thread: thread, text: filled(text) }); }

    function open(title, text) { return save({ op: "open", title: filled(title), text: filled(text) }); }

    function status(thread, value) { return save({ op: "status", thread: thread, status: value }); }

    S.onChange(pending);
    S.onResult(function (id, error) { settle(id, error && "Not saved: " + error.replace(/^not saved: /, "")); });
    if (window.__ccSession) window.__ccSession.on("connection", function () { pending(S.get()); });

    return { say: say, open: open, status: status, problem: function () { return problem; } };
})();
