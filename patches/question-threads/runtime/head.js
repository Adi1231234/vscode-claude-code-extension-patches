/* The Questions view's head: its glyph and name, how many questions are
   open and waiting, "Send all" (every answer saved and not sent yet, with
   their count; hidden when there is none), "New question", "Remind Claude"
   (nudge.js), the list's
   button (side.js) and the close button.

   make({ newQuestion, close, tools }) builds it once, `tools` the nodes
   that go before the close button; update(state) redraws what changes.
   After Send all the line under the name says how many went, for a moment:
   the button itself goes, so it is the one sign the click did something.
   On a narrow panel the buttons keep only their glyph (and Send all its
   count): question-threads-narrow.css. */
window.__ccQTHead = window.__ccQTHead || (function () {
    var P = window.__ccQTParts, el = P.el, SAID_MS = 2500;

    function counts(s) {
        if (!s.threads.length) return "";
        var open = s.threads.filter(function (t) { return t.state !== "done"; }).length;
        var waiting = s.threads.filter(function (t) { return t.state === "adi"; }).length;
        return open ? open + " open" + (waiting ? ", " + waiting + " waiting for you" : "") : "All answered";
    }

    function make(actions) {
        var h = el("div", "cc-qt-head"), glyph = el("span", "cc-qt-head-glyph"), names = el("div", "cc-qt-head-names");
        var sub = el("div", "cc-qt-head-sub"), said = "", last = null, timer = 0;
        var all = P.glyph(P.button("cc-qt-main cc-qt-all", null, sendAll), "send"), allN = el("span");
        var add = P.glyph(P.button("cc-qt-ghost cc-qt-new", null, actions.newQuestion), "plus");
        var nudge = window.__ccQTNudge.button(say);
        all.appendChild(el("span", "cc-qt-label", "Send all"));
        all.appendChild(allN);
        add.appendChild(el("span", "cc-qt-label", "New question"));
        add.setAttribute("aria-label", "New question");
        glyph.innerHTML = window.__ccQTIcon();
        names.appendChild(el("div", "cc-qt-head-title", "Questions"));
        names.appendChild(sub);
        all.hidden = true;
        [glyph, names, all, add, nudge].concat(actions.tools || [], [P.icon("cc-qt-close", "close", "Close questions", actions.close)])
            .forEach(function (c) { h.appendChild(c); });

        function say(text) {
            said = text;
            clearTimeout(timer);
            if (text) timer = setTimeout(function () { said = ""; if (last) update(last); }, SAID_MS);
            if (last) update(last);
        }

        function sendAll() {
            var n = held(last);
            all.disabled = true;
            window.__ccQTDeliver.sendAll()
                .then(function () { say("Sent " + n + (n === 1 ? " answer" : " answers") + " to Claude"); },
                    function (e) { say(e.message); })
                .then(function () { all.disabled = false; });
        }

        function held(s) {
            return s ? s.threads.reduce(function (n, t) { return n + (t.held || 0); }, 0) : 0;
        }

        function update(s) {
            var n = held(s);
            last = s;
            all.hidden = !n;
            allN.textContent = "(" + n + ")";
            all.setAttribute("aria-label", "Send all " + n + (n === 1 ? " answer" : " answers"));
            sub.textContent = said || counts(s);
        }

        return { el: h, update: update };
    }

    return { make: make };
})();
