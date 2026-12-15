/* The view's small building blocks: an element, a button, a message's time,
   a state's words, and which questions have a reply the person has not seen. */
window.__ccQTParts = window.__ccQTParts || (function () {
    var LABEL = { adi: "Waiting for you", unsent: "Not sent yet", work: "Claude's turn", done: "Done" };
    var SEEN = "cc-qt-seen:";

    function el(tag, cls, text) {
        var x = document.createElement(tag);
        if (cls) x.className = cls;
        if (text != null) x.textContent = text;
        return x;
    }

    function button(cls, text, onClick) {
        var b = el("button", cls, text);
        b.type = "button";
        b.onclick = function (ev) { ev.stopPropagation(); onClick(ev); };
        return b;
    }

    function pill(state) { return el("span", "cc-qt-pill cc-qt-s-" + state, LABEL[state] || state); }

    function two(n) { return (n < 10 ? "0" : "") + n; }

    /* Today: the time; before: the day and month too. */
    function when(at) {
        var d = new Date(at);
        if (isNaN(d)) return "";
        var t = two(d.getHours()) + ":" + two(d.getMinutes());
        return d.toDateString() === new Date().toDateString() ? t : d.getDate() + "/" + (d.getMonth() + 1) + " " + t;
    }

    /* Claude's newest word in question t, by time; "" when it has none. */
    function lastClaude(t) {
        for (var i = t.messages.length - 1; i >= 0; i--) if (t.messages[i].from === "claude") return t.messages[i].at;
        return "";
    }

    /* Panels share one localStorage, so a question read in one is read in all. */
    function key(sid, t) { return SEEN + sid + ":" + t.id; }

    function unread(sid, t) {
        try { return lastClaude(t) > (localStorage.getItem(key(sid, t)) || ""); } catch (e) { return false; }
    }

    function markSeen(sid, t) {
        var at = lastClaude(t);
        try { if (at && localStorage.getItem(key(sid, t)) !== at) localStorage.setItem(key(sid, t), at); } catch (e) {}
    }

    return { el: el, button: button, pill: pill, when: when, unread: unread, markSeen: markSeen, LABEL: LABEL };
})();
