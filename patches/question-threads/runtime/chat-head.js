/* The head of one question's conversation (chat.js): its number and title,
   its state, "Mark done" or "Reopen", and "Next" - the next question that
   waits for the person, with how many do (nav.js; hidden when none other
   does), so answering several in a row is a click each. Alt+Down does the
   same anywhere in the view (view.js), which the button shows.

   make({ mark, next(id) }) builds it once; show(state, thread) changes it in
   place (nothing in it that holds the focus is rebuilt); clear() empties it
   while the question shown is not in the list yet. */
window.__ccQTChatHead = window.__ccQTChatHead || (function () {
    var P = window.__ccQTParts, el = P.el, D = window.__ccDom;

    function make(actions) {
        var head = el("div", "cc-qt-chat-head"), title = el("div", "cc-qt-chat-title"), tools = el("div", "cc-qt-chat-tools");
        var num = el("span"), name = el("span", "cc-qt-chat-name"), pill = el("span"), nextId = null;
        var act = P.button("cc-qt-ghost cc-qt-mark", null, actions.mark), actText = el("span"), actIcon = el("span");
        var next = P.glyph(P.button("cc-qt-ghost cc-qt-next", null, function () { if (nextId) actions.next(nextId); }), "next");
        var nextText = el("span", "cc-qt-label");
        next.setAttribute("aria-keyshortcuts", "Alt+ArrowDown");
        [nextText, el("kbd", "cc-qt-kbd", "Alt+↓")].forEach(function (x) { next.appendChild(x); });
        [num, name].forEach(function (x) { title.appendChild(x); });
        [actIcon, actText].forEach(function (x) { act.appendChild(x); });
        [pill, act, next].forEach(function (x) { tools.appendChild(x); });
        [title, tools].forEach(function (x) { head.appendChild(x); });

        function show(s, t) {
            D.setClass(num, "cc-qt-num cc-qt-s-" + t.state);
            D.setText(num, t.n);
            D.setText(name, t.title);
            P.reads(name, t.title);
            D.setClass(pill, "cc-qt-pill cc-qt-s-" + t.state);
            D.setText(pill, P.LABEL[t.state] || t.state);
            var done = t.status === "done";
            if (actText.textContent !== (done ? "Reopen" : "Mark done")) {
                actText.textContent = done ? "Reopen" : "Mark done";
                actIcon.innerHTML = window.__ccQTGlyph(done ? "reopen" : "check");
            }
            var w = window.__ccQTNav.waiting(s, t.id);
            nextId = w.next;
            D.setAttr(next, "hidden", !w.next);
            D.setText(nextText, "Next waiting (" + w.count + ")");
            D.setAttr(next, "aria-label", "Next question waiting for you, " + w.count + " waiting");
        }

        function clear() {
            D.setClass(num, "");
            D.setText(num, "");
            D.setText(name, "");
            D.setAttr(next, "hidden", true);
        }

        return { el: head, show: show, clear: clear };
    }

    return { make: make };
})();
