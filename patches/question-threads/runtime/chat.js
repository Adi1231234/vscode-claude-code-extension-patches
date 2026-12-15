/* One question's conversation: its head (number, title, state, Done or
   Reopen), the messages as bubbles - Claude's at the start side, the
   person's at the end - and the box to answer in.

   make({ back }) builds the pane once; pane.show(state, id) updates it for
   the question with that id. Nothing that can hold the focus or a selection
   is rebuilt on an update: the head's controls are kept and changed in
   place, the messages are redrawn only when they changed, and the box
   (composer.js) is never rebuilt, so what is typed survives, with its draft
   kept per question. A sent answer leaves the box only once the host has
   it; when it was not saved it stays, with why. The messages stay scrolled
   to their end when they were there. */
window.__ccQTChat = window.__ccQTChat || (function () {
    var P = window.__ccQTParts, el = P.el, Q = window.__ccQTDeliver, S = window.__ccQTState;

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

    /* What the bubbles show, so an update that changes none redraws none. */
    function shape(t) {
        return t.messages.map(function (m) { return m.id + (m.told ? "+" : "-"); }).join(",");
    }

    function make(actions) {
        var pane = el("div", "cc-qt-chat cc-qt-talk"), cur = null, sid = null, drawn = "", failure = "";
        var sending = new Set();   // the questions an answer is being saved in
        var head = el("div", "cc-qt-chat-head"), title = el("div", "cc-qt-chat-title"), tools = el("div", "cc-qt-chat-tools");
        var pill = el("span"), act = P.button("cc-qt-act", "", mark);
        var msgs = el("div", "cc-qt-scroll"), note = el("div", "cc-qt-note");
        var box = window.__ccQTComposer("Answer Claude", "Send", send);
        title.dir = "auto";
        tools.appendChild(pill);
        tools.appendChild(act);
        [P.button("cc-qt-back", "Questions", actions.back), title, tools].forEach(function (x) { head.appendChild(x); });
        [head, msgs, note, box.el].forEach(function (x) { pane.appendChild(x); });

        /* Says why a write in question id failed, if that question is still shown. */
        function fail(id) {
            return function (e) {
                if (id !== cur) return;
                failure = e.message;
                note.textContent = failure;
            };
        }

        function mark() {
            var t = cur == null ? null : S.thread(cur);
            if (t) Q.status(t.id, t.status === "done" ? "adi" : "done").then(null, fail(t.id));
        }

        function send() {
            var text = box.value(), id = cur, at = sid;
            if (id == null || !text || sending.has(id)) return;
            sending.add(id);
            failure = "";
            Q.say(id, text).then(function () { box.sent(at, id, text); }, fail(id))
                .then(function () { sending.delete(id); });
        }

        function show(s, id) {
            if (id !== cur || s.sid !== sid) {
                cur = id;
                sid = s.sid;
                drawn = "";
                failure = "";
                box.load(sid, cur);
            }
            var t = id == null ? null : S.thread(id);
            if (!t) {   // not in the list yet (just opened): nothing of another question stays
                title.textContent = "";
                msgs.textContent = "";
                drawn = "";
                return;
            }
            title.textContent = t.n + ". " + t.title;
            pill.className = "cc-qt-pill cc-qt-s-" + t.state;
            pill.textContent = P.LABEL[t.state] || t.state;
            act.textContent = t.status === "done" ? "Reopen" : "Mark done";
            if (shape(t) !== drawn) {
                var atEnd = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
                msgs.textContent = "";
                t.messages.forEach(function (m) { msgs.appendChild(bubble(m)); });
                drawn = shape(t);
                if (atEnd) msgs.scrollTop = msgs.scrollHeight;
            }
            note.textContent = failure || s.error || Q.problem();
            P.markSeen(s.sid, t);
        }

        return { el: pane, show: show, focus: box.focus, current: function () { return cur; } };
    }

    return { make: make };
})();
