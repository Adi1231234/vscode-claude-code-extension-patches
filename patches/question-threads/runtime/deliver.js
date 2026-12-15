/* question-threads: what the person writes, saved and handed to Claude.

   A question or a message is saved first (the host writes it to the
   session's file, not yet sent), then sent into the chat as an ordinary
   message from the person, "[Question n: title]" and the text, through the
   session's own send - the one the app's message box and the prompt queue
   use. Sent while Claude works, it reaches Claude at its next step, as a
   message typed then does. Once the send went through, the host marks it
   told.

   The host says which panel sends what (state.toSend, host/senders.js), so
   two panels on one conversation never both send it. Something that never
   got sent (the panel closed, the editor or the computer restarted, no
   Claude running) stays "not sent" in the file and is handed to a panel the
   next time that conversation is open. One send at a time per message; a
   failure stays not sent, says why, and is tried again on the next change. */
window.__ccQTDeliver = window.__ccQTDeliver || (function () {
    var S = window.__ccQTState, D = window.__ccQTDerive;
    var tried = new Set(), problem = "";

    function newId() {
        return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    }

    function session() {
        var s = S.get().store;
        return s && typeof s.send === "function" && s.connection && s.connection.value ? s : null;
    }

    async function hand(t, m) {
        var s = session();
        if (!s || tried.has(m.id)) return;
        tried.add(m.id);
        try {
            await s.send(D.prompt(t, m), [], false);
            problem = "";
            S.send({ op: "told", ids: [m.id] });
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

    function filled(v) { return String(v || "").trim(); }

    /* Each saves, and the send follows once the host has it in the file. */
    function say(thread, text) {
        return !!filled(text) && S.send({ op: "say", thread: thread, id: newId(), text: filled(text) });
    }

    /* The new question's id, or "" when it could not be handed to the host. */
    function open(title, text) {
        if (!filled(title) || !filled(text)) return "";
        var id = newId();
        return S.send({ op: "open", id: id, title: filled(title), text: filled(text) }) ? id : "";
    }

    function status(thread, value) { return S.send({ op: "status", thread: thread, id: newId(), status: value }); }

    S.onChange(pending);
    if (window.__ccSession) window.__ccSession.on("connection", function () { pending(S.get()); });

    return { say: say, open: open, status: status, problem: function () { return problem; } };
})();
