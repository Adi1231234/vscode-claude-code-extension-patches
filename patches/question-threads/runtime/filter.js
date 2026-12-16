/* Which questions the list shows, by state: a row of toggle buttons over the
   list (side.js) - All, and one per state with how many are in it. Any
   number of states can be on together; All, or every state on, or none,
   is all of them. A state on shows a check where its colour's dot was
   (a filter chip's own sign of "on"); one with no questions, and not on, is
   disabled rather than hidden, so the row keeps its shape and never offers
   an empty list. The choice is kept (localStorage, so every panel and
   conversation start from the last one chosen, a reload too); with none
   kept it is All.

   keeps(state) says whether the list shows questions in that state (list.js);
   make(changed) builds the row, which follows the questions by itself
   (state.js) and calls changed() after the person changes the choice. */
window.__ccQTFilter = window.__ccQTFilter || (function () {
    var P = window.__ccQTParts, S = window.__ccQTState, KEY = "cc-qt-filter";
    var SHORT = { adi: "Waiting", unsent: "Not sent", work: "Claude's turn", done: "Done" };
    var on = load();   // the states shown, or null for all

    function load() {
        try {
            var v = JSON.parse(localStorage.getItem(KEY));
            var list = Array.isArray(v) ? v.filter(function (x) { return P.STATES.indexOf(x) >= 0; }) : [];
            return list.length && list.length < P.STATES.length ? list : null;
        } catch (e) { return null; }
    }

    function save() {
        try { if (on) localStorage.setItem(KEY, JSON.stringify(on)); else localStorage.removeItem(KEY); } catch (e) {}
    }

    function keeps(state) { return !on || on.indexOf(state) >= 0; }

    /* The person pressed state's button (null: All). */
    function choose(state) {
        if (!state) on = null;
        else {
            var next = (on || []).filter(function (x) { return x !== state; });
            if (next.length === (on || []).length) next.push(state);
            on = next.length && next.length < P.STATES.length ? next : null;
        }
        save();
    }

    function make(changed) {
        var dom = window.__ccDom, row = P.el("div", "cc-qt-filter"), buttons = {};
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", "Show questions");
        [null].concat(P.STATES).forEach(function (state) {
            var b = P.button("cc-qt-chip " + (state ? "cc-qt-s-" + state : "cc-qt-chip-all"), null, function () { choose(state); update(); changed(); });
            if (state) {
                b.appendChild(P.el("span", "cc-qt-chip-dot"));
                b.appendChild(P.glyph(P.el("span", "cc-qt-chip-check"), "check"));
            }
            b.appendChild(P.el("span", null, state ? SHORT[state] : "All"));
            if (state) b.appendChild(P.el("span", "cc-qt-chip-n"));
            buttons[state || "all"] = b;
            row.appendChild(b);
        });

        function update() {
            var s = S.get(), count = {};
            s.threads.forEach(function (t) { count[t.state] = (count[t.state] || 0) + 1; });
            dom.setAttr(buttons.all, "aria-pressed", String(!on));
            P.STATES.forEach(function (state) {
                var b = buttons[state], n = count[state] || 0, pressed = !!on && on.indexOf(state) >= 0;
                dom.setAttr(b, "aria-pressed", String(pressed));
                dom.setAttr(b, "disabled", !n && !pressed);
                dom.setText(b.lastChild, n);
                dom.setAttr(b, "aria-label", P.LABEL[state] + ", " + n);
            });
        }

        S.onChange(update);
        update();
        return row;
    }

    return { keeps: keeps, make: make };
})();
