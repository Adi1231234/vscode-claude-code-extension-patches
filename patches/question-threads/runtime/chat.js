/* One question's conversation: its head (number, title, state, Done or
   Reopen), the messages as bubbles - Claude's at the start side, the
   person's at the end - and the box to answer in.

   make() builds the pane once; pane.show(state, id) redraws it for the
   question with that id. The box is never rebuilt, so what is typed survives
   every update, and its draft is kept per question until it is sent (a
   draft is the one thing a restart would otherwise lose). Enter sends,
   Shift+Enter is a new line. The list of messages stays at its end when it
   was there. */
window.__ccQTChat = window.__ccQTChat || (function () {
    var P = window.__ccQTParts, el = P.el, DRAFT = "cc-qt-draft:";

    function bubble(m) {
        if (m.from === "sys") {
            var who = m.by === "adi" ? "You" : "Claude";
            return el("div", "cc-qt-sys", who + (m.status === "done" ? " marked it done" : " opened it again") + " - " + P.when(m.at));
        }
        var b = el("div", "cc-qt-msg cc-qt-msg-" + (m.from === "adi" ? "adi" : "claude"));
        var text = el("div", "cc-qt-msg-text");
        text.dir = "auto";   // one direction per message, from its own text
        text.appendChild(window.__ccQTMarkdown(m.text));
        b.appendChild(text);
        b.appendChild(el("div", "cc-qt-msg-when", (m.from === "adi" && !m.told ? "Not sent yet - " : "") + P.when(m.at)));
        return b;
    }

    function make(actions) {
        var pane = el("div", "cc-qt-chat cc-qt-talk"), cur = null, sid = null;
        var head = el("div", "cc-qt-chat-head"), title = el("div", "cc-qt-chat-title"), tools = el("div", "cc-qt-chat-tools");
        var msgs = el("div", "cc-qt-msgs"), note = el("div", "cc-qt-note");
        var box = window.__ccQTComposer("Answer Claude", "Send", send);
        title.dir = "auto";
        head.appendChild(P.button("cc-qt-back", "Questions", actions.back));
        head.appendChild(title);
        head.appendChild(tools);
        [head, msgs, note, box.el].forEach(function (x) { pane.appendChild(x); });

        function send() {
            if (cur == null || !box.value()) return;
            if (!window.__ccQTDeliver.say(cur, box.value())) { note.textContent = "Not saved: this panel has no line to the editor yet."; return; }
            box.clear();
        }

        function show(s, id) {
            var t = id == null ? null : window.__ccQTState.thread(id);
            if (id !== cur || s.sid !== sid) {
                cur = id;
                sid = s.sid;
                box.load(cur == null ? null : DRAFT + sid + ":" + cur);
            }
            if (!t) return;
            var atEnd = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
            title.textContent = t.n + ". " + t.title;
            tools.textContent = "";
            tools.appendChild(P.pill(t.state));
            var done = t.status === "done";
            tools.appendChild(P.button("cc-qt-act", done ? "Reopen" : "Mark done", function () { actions.status(t.id, done ? "adi" : "done"); }));
            msgs.textContent = "";
            t.messages.forEach(function (m) { msgs.appendChild(bubble(m)); });
            note.textContent = s.error || window.__ccQTDeliver.problem();
            if (atEnd) msgs.scrollTop = msgs.scrollHeight;
            P.markSeen(s.sid, t);
        }

        return { el: pane, show: show, focus: box.focus, current: function () { return cur; } };
    }

    return { make: make };
})();
