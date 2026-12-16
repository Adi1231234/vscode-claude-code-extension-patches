/* A question of the person's own: a title and the question. It opens a
   thread like Claude's do, and goes into the chat as
   "[Question n: title]" and the text, so Claude answers in that thread.

   Like an answer it is saved held, for Send all, or sent at once with Send
   now. make({ back, sent(id) }) builds the pane once; pane.reset(sid)
   readies it for that conversation (the question's draft is kept per
   conversation).
   What was typed leaves the pane only once the host has the question; when
   it was not saved it stays, with why. */
window.__ccQTAsk = window.__ccQTAsk || (function () {
    var P = window.__ccQTParts, el = P.el;

    function make(actions) {
        var pane = el("div", "cc-qt-chat cc-qt-ask"), note = el("div", "cc-qt-note"), sending = false, sid = null;
        var head = el("div", "cc-qt-chat-head"), name = el("input", "cc-qt-input cc-qt-ask-title");
        var box = window.__ccQTComposer("Your question to Claude", ask);
        name.type = "text";
        name.dir = "auto";
        name.placeholder = "A few words to know it by";
        name.setAttribute("aria-label", "Title");
        head.appendChild(el("div", "cc-qt-chat-title", "New question"));
        head.appendChild(P.button("cc-qt-ghost", "Cancel", actions.back));
        var body = el("div", "cc-qt-scroll cc-qt-ask-body");
        body.appendChild(el("label", "cc-qt-ask-label", "Title"));
        body.appendChild(name);
        body.appendChild(el("div", "cc-qt-ask-hint", "Claude answers in the new thread. The question also goes into the chat, like a message you type."));
        body.appendChild(el("div", "cc-qt-ask-label", "Question"));
        [head, body, note, box.el].forEach(function (x) { pane.appendChild(x); });
        name.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); box.focus(); }
        });

        function ask(now) {
            var title = name.value.trim(), text = box.value();
            if (!title) { note.textContent = "Give the question a title."; name.focus(); return; }
            if (!text) { note.textContent = "Write the question."; box.focus(); return; }
            if (sending) return;
            sending = true;
            note.textContent = "";
            var at = sid;
            var Q = window.__ccQTDeliver;
            Q.open(title, text).then(function (id) {
                if (box.sent(at, "new", text) && name.value.trim() === title) name.value = "";
                sending = false;
                actions.sent(id);
                if (now) return Q.sendQuestion(id, id);
            }, function (e) { sending = false; throw e; }).then(null, function (e) { note.textContent = e.message; });
        }

        function reset(next) {
            sid = next;
            note.textContent = "";
            box.load(sid, "new");
        }

        return { el: pane, reset: reset, focus: function () { name.focus(); } };
    }

    return { make: make };
})();
