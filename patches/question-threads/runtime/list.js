/* The questions list, the view's sidebar: one row per question, grouped by
   state - waiting for the person first, done last - each with its number
   (in its state's colour, with a dot while Claude's reply there is unread),
   title, the newest word in it and when. A narrow panel shows the numbers
   only (question-threads.css). draw(box, state, current, open) rebuilds
   it; a row's click is open(id). It shows the states the filter keeps
   (filter.js), and says so when that leaves none. order(state, every) is
   the ids top to bottom (every: those the filter hides too), empty(state)
   what the view says while there are none, keys(box) the arrow keys in it.
   A row that had the focus has it again after the rebuild: Claude writing
   in any question must not throw a keyboard user back to the top. */
window.__ccQTList = window.__ccQTList || (function () {
    var P = window.__ccQTParts, el = P.el;

    /* The newest word in it, or the draft typed and not saved (where the
       person left words): its text reads in its own direction, and the
       English "You:" / "Draft:" before it in its own (question-threads.css) -
       the space after it outside, or an RTL line draws it on the far side. */
    function preview(sid, t) {
        var prev = el("span", "cc-qt-row-prev"), m = t.last, draft = P.draft(sid, t.id);
        var text = draft || (m ? m.text.replace(/\*\*|`/g, "") : "");
        var lead = draft ? "cc-qt-row-draft" : m && m.from === "adi" ? "cc-qt-row-who" : null;
        if (lead) prev.appendChild(el("span", lead, draft ? "Draft:" : "You:"));
        prev.appendChild(document.createTextNode((lead ? " " : "") + text.replace(/\s+/g, " ")));
        return P.reads(prev, text);
    }

    function row(sid, t, current, open) {
        var unread = P.unread(sid, t);
        var r = P.button("cc-qt-row cc-qt-row-" + t.state + (t.id === current ? " cc-qt-row-on" : "") + (unread ? " cc-qt-row-new" : ""),
            null, function () { open(t.id); });
        r.setAttribute("aria-label", "Question " + t.n + ": " + t.title + (unread ? ", new reply" : ""));
        if (t.id === current) r.setAttribute("aria-current", "true");
        r.setAttribute("data-id", t.id);
        var num = el("span", "cc-qt-num cc-qt-s-" + t.state, String(t.n));
        if (unread) num.appendChild(el("span", "cc-qt-dot"));
        var title = P.reads(el("span", "cc-qt-row-title", t.title), t.title);
        var side = el("span", "cc-qt-row-when", t.last ? P.when(t.last.at) : "");
        [num, title, side, preview(sid, t)].forEach(function (x) { r.appendChild(x); });
        return r;
    }

    function empty(s) {
        if (s.error) return s.error;
        if (!s.sid) return "Questions appear here once this conversation has started.";
        if (!s.ready) return "Loading...";
        return "No questions yet. When Claude needs your answer on something, it opens a question here, one thread each. To ask Claude something in a thread of its own, use New question.";
    }

    function draw(box, s, current, open) {
        var had = box.contains(document.activeElement) ? document.activeElement.getAttribute("data-id") : null;
        fill(box, s, current, open);
        var again = had && Array.prototype.filter.call(box.children, function (r) { return r.getAttribute("data-id") === had; })[0];
        if (again) again.focus();
    }

    function fill(box, s, current, open) {
        box.textContent = "";
        var shown = groups(s);
        if (!shown.length && s.threads.length) box.appendChild(el("p", "cc-qt-list-none", "No questions in the states chosen above."));
        shown.forEach(function (g) {
            var head = el("div", "cc-qt-group", P.LABEL[g.state]);
            head.appendChild(el("span", "cc-qt-group-n", String(g.list.length)));
            box.appendChild(head);
            g.list.forEach(function (t) { box.appendChild(row(s.sid, t, current, open)); });
        });
    }

    function groups(s, every) {
        return P.STATES.filter(function (state) { return every || window.__ccQTFilter.keeps(state); }).map(function (state) {
            return { state: state, list: s.threads.filter(function (t) { return t.state === state; }) };
        }).filter(function (g) { return g.list.length; });
    }

    function order(s, every) {
        return groups(s, every).reduce(function (ids, g) { return ids.concat(g.list.map(function (t) { return t.id; })); }, []);
    }

    /* Up / Down move between the rows, Home / End to the first and last, as
       in a list of the editor's; Enter or Space opens the row (a button). */
    function keys(box) {
        box.addEventListener("keydown", function (ev) {
            var rows = Array.prototype.slice.call(box.querySelectorAll(".cc-qt-row")), at = rows.indexOf(document.activeElement);
            var to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[ev.key];
            if (to == null || at < 0 || !rows[to]) return;
            ev.preventDefault();
            rows[to].focus();
        });
    }

    return { draw: draw, order: order, empty: empty, keys: keys };
})();
