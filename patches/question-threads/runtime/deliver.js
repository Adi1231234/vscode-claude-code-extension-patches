/* question-threads: what the person writes, saved and handed to Claude.

   A question or a message is saved held (the host writes it as an event,
   hold: true, not yet told): it waits until the person sends it - "Send
   all" sends every held one, "Send now" that question's (send/sendAll, one
   send event). Then everything this panel is to send goes into the chat as
   ONE ordinary message from the person, each question's text under its
   "[Question n: title]" line (derive.js prompt), through the session's own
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

    /* text into the chat as the person's own message, through the session's
       send; rejects when no Claude runs in this panel yet. */
    function chat(text) {
        var s = session();
        if (!s) return Promise.reject(new Error("Not sent: no Claude is running in this panel yet."));
        return Promise.resolve(s.send(text, [], false, undefined, { cancelParkedDialogs: false }));
    }

    /* items: [{ t, m }], handed to Claude in one chat message. */
    async function hand(items) {
        var sid = S.get().sid;
        items = items.filter(function (x) { return !tried.has(x.m.id) && !O.has(x.m.id); });
        if (!session() || !items.length) return;
        items.forEach(function (x) { tried.add(x.m.id); });
        try {
            await chat(D.prompt(items));
            problem = "";
            items.forEach(function (x) { O.owe(x.m.id, sid); });
        } catch (e) {
            items.forEach(function (x) { tried.delete(x.m.id); });
            problem = "Not sent to Claude: " + (e && e.message || e);
        }
    }

    /* The person's messages in state that pass test, as [{ t, m }]. */
    function theirs(state, test) {
        var out = [];
        state.threads.forEach(function (t) {
            t.messages.forEach(function (m) { if (m.from === "adi" && !m.told && test(m, t)) out.push({ t: t, m: m }); });
        });
        return out;
    }

    /* Everything this panel is to send now (host/senders.js), together. */
    function pending(state) {
        var mine = state.toSend;
        if (mine && mine.length) hand(theirs(state, function (m) { return !m.held && mine.indexOf(m.id) >= 0; }));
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

    /* Sends the held messages with these ids. */
    function release(ids) {
        return ids.length ? save({ op: "send", ids: ids }) : Promise.resolve(null);
    }

    function heldIds(test) {
        return theirs(S.get(), function (m, t) { return m.held && test(t); }).map(function (x) { return x.m.id; });
    }

    /* Every held message, of every question. */
    function sendAll() { return release(heldIds(function () { return true; })); }

    /* Every held message of question thread, with saved (an id just saved,
       which the list may not have yet). */
    function sendQuestion(thread, saved) {
        var ids = heldIds(function (t) { return t.id === thread; });
        if (saved && ids.indexOf(saved) < 0) ids.push(saved);
        return release(ids);
    }

    /* A message or a question of the person's, saved held; resolve with its id. */
    function say(thread, text) { return save({ op: "say", thread: thread, text: filled(text), hold: true }); }

    function open(title, text) { return save({ op: "open", title: filled(title), text: filled(text), hold: true }); }

    function held() { return heldIds(function () { return true; }).length; }

    function status(thread, value) { return save({ op: "status", thread: thread, status: value }); }

    S.onChange(pending);
    S.onResult(function (id, error) { settle(id, error && "Not saved: " + error.replace(/^not saved: /, "")); });
    if (window.__ccSession) window.__ccSession.on("connection", function () { pending(S.get()); });

    return { chat: chat, say: say, open: open, status: status, sendAll: sendAll, sendQuestion: sendQuestion, held: held, problem: function () { return problem; } };
})();
