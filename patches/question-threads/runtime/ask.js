/* A question of the person's own: a title and the question. It opens a
   thread like Claude's do, and goes into the chat as
   "[Question n: title]" and the text, so Claude answers in that thread.

   make({ back, sent(id) }) builds the pane once; pane.reset(sid) readies it for
   that conversation (the text's draft is kept per conversation). */
window.__ccQTAsk = window.__ccQTAsk || (function () {
    var P = window.__ccQTParts, el = P.el, DRAFT = "cc-qt-draft:";

    function make(actions) {
        var pane = el("div", "cc-qt-chat cc-qt-ask"), note = el("div", "cc-qt-note");
        var head = el("div", "cc-qt-chat-head"), name = el("input", "cc-qt-input cc-qt-ask-title");
        var box = window.__ccQTComposer("Your question to Claude", "Ask", ask);
        name.type = "text";
        name.dir = "auto";
        name.placeholder = "A few words to know it by";
        name.setAttribute("aria-label", "Title");
        head.appendChild(P.button("cc-qt-back", "Questions", actions.back));
        head.appendChild(el("div", "cc-qt-chat-title", "New question"));
        var body = el("div", "cc-qt-msgs cc-qt-ask-body");
        body.appendChild(el("label", "cc-qt-ask-label", "Title"));
        body.appendChild(name);
        body.appendChild(el("div", "cc-qt-ask-hint", "Claude answers in the new thread. The question also goes into the chat, like a message you type."));
        [head, body, note, box.el].forEach(function (x) { pane.appendChild(x); });
        name.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" && !ev.isComposing) { ev.preventDefault(); box.focus(); }
        });

        function ask() {
            var title = name.value.trim();
            if (!title) { note.textContent = "Give the question a title."; name.focus(); return; }
            if (!box.value()) { note.textContent = "Write the question."; box.focus(); return; }
            var id = window.__ccQTDeliver.open(title, box.value());
            if (!id) { note.textContent = "Not saved: this conversation has not started yet, or the panel has no line to the editor."; return; }
            name.value = "";
            box.clear();
            note.textContent = "";
            actions.sent(id);
        }

        function reset(sid) {
            note.textContent = "";
            box.load(sid ? DRAFT + sid + ":new" : null);
        }

        return { el: pane, reset: reset, focus: function () { name.focus(); } };
    }

    return { make: make };
})();
