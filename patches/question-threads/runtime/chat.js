/* One question's conversation: its head (chat-head.js), the messages
   (bubble.js) and the box to answer in.

   make({ engaged, next(id) }) builds the pane once; pane.show(state, id, read)
   updates it for the question with that id, and counts Claude's replies in
   it as read only when read is true - the person chose it or acted in it,
   not when the view picked it by itself. A click or the focus inside the
   pane is acting in it (engaged()). Nothing that can hold the focus or a selection
   is rebuilt on an update: the head's controls are kept and changed in
   place, the messages are redrawn only when they changed, and the box
   (composer.js) is never rebuilt, so what is typed survives, with its draft
   kept per question. A sent answer leaves the box only once the host has
   it; when it was not saved it stays, with why. The messages stay scrolled
   to their end when they were there, once their text is in (bubble.js). */
window.__ccQTChat = window.__ccQTChat || (function () {
    var P = window.__ccQTParts, el = P.el, D = window.__ccDom, Q = window.__ccQTDeliver, S = window.__ccQTState;

    /* What the messages show, so an update that changes none redraws none. */
    function shape(t) {
        return t.state + ":" + t.messages.map(function (m) { return m.id + (m.told ? "+" : m.held ? "h" : "-"); }).join(",");
    }

    function make(actions) {
        var pane = el("div", "cc-qt-chat cc-qt-talk"), cur = null, sid = null, drawn = "", ids = null, failure = "";
        var sending = new Set();   // the questions an answer is being saved in
        var head = window.__ccQTChatHead.make({ mark: mark, next: actions.next });
        var msgs = el("div", "cc-qt-scroll"), note = el("div", "cc-qt-note");
        var box = window.__ccQTComposer("Answer Claude", send);
        [head.el, msgs, note, box.el].forEach(function (x) { pane.appendChild(x); });
        pane.addEventListener("pointerdown", actions.engaged);
        pane.addEventListener("focusin", actions.engaged);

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

        /* now: this question's held answers go to Claude at once, this one with them. */
        function send(now) {
            var text = box.value(), id = cur, at = sid;
            if (id == null || sending.has(id)) return;
            if (!text) { if (now) Q.sendQuestion(id).then(null, fail(id)); return; }
            sending.add(id);
            failure = "";
            Q.say(id, text).then(function (saved) {
                box.sent(at, id, text);
                sending.delete(id);
                if (now) return Q.sendQuestion(id, saved);
            }, function (e) { sending.delete(id); throw e; }).then(null, fail(id));
        }

        function show(s, id, read) {
            if (id !== cur || s.sid !== sid) {
                cur = id;
                sid = s.sid;
                drawn = "";
                ids = null;   // a question shown anew: none of its messages eases in
                failure = "";
                box.load(sid, cur);
            }
            var t = id == null ? null : S.thread(id);
            if (!t) {   // not in the list yet (just opened): nothing of another question stays
                head.clear();
                if (msgs.firstChild) { window.__ccQTBubble.release(msgs); msgs.textContent = ""; }
                drawn = "";
                return;
            }
            head.show(s, t);
            if (shape(t) !== drawn) {
                var atEnd = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
                ids = window.__ccQTBubble.draw(msgs, t, ids, function () { if (atEnd) msgs.scrollTop = msgs.scrollHeight; });
                drawn = shape(t);
            }
            D.setText(note, failure || s.error || Q.problem());
            if (read) P.markSeen(s.sid, t);
        }

        return { el: pane, show: show, focus: box.focus, current: function () { return cur; } };
    }

    return { make: make };
})();
