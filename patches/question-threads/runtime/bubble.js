/* A question's conversation, as chat.js draws it: a divider for each day
   ("Today", "Yesterday", a date), Claude's messages at the start side, the
   person's at the end, a change of state ("marked it done") as a line
   between them, and while it is Claude's turn a bubble that says so.

   __ccQTBubble.draw(box, thread, known, drawn) fills box; `known` is the ids
   drawn before (null on a first draw), so only a message that just came eases
   in. It answers the ids it drew, and calls drawn() once every message's text
   is in the panel: Claude's are drawn by the app's markdown (app-markdown.js),
   which puts them in a moment later. */
window.__ccQTBubble = window.__ccQTBubble || (function () {
    var P = window.__ccQTParts, el = P.el, M = window.__ccQTMarkdown;

    /* A message right after one of the same side joins its group (closer,
       and the bubble's corner shows it); an answer saved for Send all is a
       draft until it goes. */
    function bubble(m, prev, wait) {
        var b;
        if (m.from === "sys") {
            var who = m.by === "adi" ? "You" : "Claude";
            b = P.glyph(el("div", "cc-qt-sys"), m.status === "done" ? "check" : "reopen");
            b.appendChild(el("span", null, who + (m.status === "done" ? " marked it done" : " opened it again") + " · " + P.time(m.at)));
            return b;
        }
        var side = m.from === "adi" ? "adi" : "claude";
        b = el("div", "cc-qt-msg cc-qt-msg-" + side + (prev && prev.from === m.from ? " cc-qt-msg-more" : "") +
            (side === "adi" && !m.told && m.held ? " cc-qt-msg-draft" : ""));
        var text = el("div", "cc-qt-msg-text");
        if (side === "claude") M.claude(text, m.text, wait());
        else M.plain(text, m.text);
        b.appendChild(text);
        b.appendChild(when(m));
        return b;
    }

    /* When it was written, and for the person's: not sent yet (saved for
       Send all) or on its way. */
    function when(m) {
        var w = el("div", "cc-qt-msg-when"), not = m.from !== "adi" || m.told ? "" : m.held ? "Not sent yet" : "Sending";
        if (not) P.glyph(w, "clock").appendChild(el("span", null, not + " · "));
        w.appendChild(document.createTextNode(P.time(m.at)));
        return w;
    }

    /* Claude's turn: three dots where its answer will come. */
    function turn() {
        var b = el("div", "cc-qt-msg cc-qt-msg-claude cc-qt-turn");
        b.setAttribute("role", "status");
        ["", "", ""].forEach(function () { b.appendChild(el("span", "cc-qt-turn-dot")); });
        b.appendChild(el("span", "cc-qt-turn-text", "Claude's turn"));
        return b;
    }

    /* drawn() once every text asked for (wait()) is in, and the draw is done. */
    function counter(drawn) {
        var left = 1;
        function one() { if (--left === 0) drawn(); }
        return {
            wait: function () { var done = false; left++; return function () { if (!done) { done = true; one(); } }; },
            done: one
        };
    }

    function draw(box, t, known, drawn) {
        var last = "", c = counter(drawn || function () {});
        M.release(box);
        box.textContent = "";
        t.messages.forEach(function (m, i) {
            var d = P.day(m.at), prev = t.messages[i - 1];
            if (d !== last) { box.appendChild(el("div", "cc-qt-day", d)); prev = null; }
            last = d;
            var b = bubble(m, prev, c.wait);
            if (known && known.indexOf(m.id) < 0) b.classList.add("cc-qt-msg-in");
            box.appendChild(b);
        });
        if (t.state === "work") box.appendChild(turn());
        c.done();
        return t.messages.map(function (m) { return m.id; });
    }

    return { draw: draw, release: M.release };
})();
