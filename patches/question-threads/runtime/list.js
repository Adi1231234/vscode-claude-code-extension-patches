/* The questions list: one row per question, grouped by state - waiting for
   the person first, done last - each with its number, title, the newest
   word in it and when, and a dot while Claude's reply there is unread.
   draw(box, state, current, open) rebuilds it; a row's click is open(id). */
window.__ccQTList = window.__ccQTList || (function () {
    var P = window.__ccQTParts, el = P.el;
    var ORDER = ["adi", "unsent", "work", "done"];

    function preview(t) {
        var m = t.last;
        if (!m) return "";
        return (m.from === "adi" ? "You: " : "") + m.text.replace(/\*\*|`/g, "").replace(/\s+/g, " ");
    }

    function row(sid, t, current, open) {
        var r = P.button("cc-qt-row" + (t.id === current ? " cc-qt-row-on" : ""), null, function () { open(t.id); });
        r.setAttribute("aria-label", "Question " + t.n + ": " + t.title);
        var num = el("span", "cc-qt-num", String(t.n));
        var title = el("span", "cc-qt-row-title", t.title);
        title.dir = "auto";
        var side = el("span", "cc-qt-row-when", t.last ? P.when(t.last.at) : "");
        if (P.unread(sid, t)) side.appendChild(el("span", "cc-qt-dot"));
        var prev = el("span", "cc-qt-row-prev", preview(t));
        prev.dir = "auto";
        [num, title, side, prev].forEach(function (x) { r.appendChild(x); });
        return r;
    }

    function empty(s) {
        if (s.error) return s.error;
        if (!s.sid) return "Questions appear here once this conversation has started.";
        if (!s.ready) return "Loading...";
        return "No questions yet. When Claude needs your answer on something, it opens a question here, one thread each. To ask Claude something in a thread of its own, use New question.";
    }

    function draw(box, s, current, open) {
        box.textContent = "";
        if (!s.threads.length) {
            box.appendChild(el("div", "cc-qt-empty", empty(s)));
            return;
        }
        ORDER.forEach(function (state) {
            var list = s.threads.filter(function (t) { return t.state === state; });
            if (!list.length) return;
            box.appendChild(el("div", "cc-qt-group", P.LABEL[state] + " (" + list.length + ")"));
            list.forEach(function (t) { box.appendChild(row(s.sid, t, current, open)); });
        });
    }

    return { draw: draw };
})();
