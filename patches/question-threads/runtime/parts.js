/* The view's small building blocks: an element, a button, a message's time
   and day, a state's words, the drafts not saved, which questions have a
   reply the person has not seen, and which way a text reads. */
window.__ccQTParts = window.__ccQTParts || (function () {
    var LABEL = { adi: "Waiting for you", unsent: "Not sent yet", work: "Claude's turn", done: "Done" };
    var STATES = ["adi", "unsent", "work", "done"];   // the list's order: waiting for the person first
    var SEEN = "cc-qt-seen:", DRAFT = "cc-qt-draft:";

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

    /* A glyph of glyphs.js at the start of a button (or any element). */
    function glyph(node, name) {
        node.insertAdjacentHTML("afterbegin", window.__ccQTGlyph(name));
        return node;
    }

    /* A button that is only a glyph: its name is its aria-label. */
    function icon(cls, name, label, onClick) {
        var b = glyph(button("cc-qt-icon " + cls, null, onClick), name);
        b.setAttribute("aria-label", label);
        return b;
    }

    /* The direction of a text the person or Claude wrote, decided once for the
       whole of it as message-bidi does (lib/js/ccBidi.js), never first-strong:
       a Hebrew line that opens with "llama.cpp" is Hebrew. With no strong word
       either way it inherits the view's. */
    function reads(node, text) {
        window.__ccDom.setAttr(node, "dir", window.__ccBidi.of(text) || null);
        return node;
    }

    /* "rtl" or "ltr": the direction the view is laid out in (patches/rtl). */
    function layout(node) { return getComputedStyle(node).direction; }

    function pill(state) { return el("span", "cc-qt-pill cc-qt-s-" + state, LABEL[state] || state); }

    function two(n) { return (n < 10 ? "0" : "") + n; }

    function time(at) {
        var d = new Date(at);
        return isNaN(d) ? "" : two(d.getHours()) + ":" + two(d.getMinutes());
    }

    /* Today: the time; before: the day and month too. */
    function when(at) {
        var d = new Date(at);
        if (isNaN(d)) return "";
        return d.toDateString() === new Date().toDateString() ? time(at) : d.getDate() + "/" + (d.getMonth() + 1) + " " + time(at);
    }

    /* The day a message was written, as a conversation's divider says it. */
    function day(at) {
        var d = new Date(at), y = new Date();
        if (isNaN(d)) return "";
        if (d.toDateString() === y.toDateString()) return "Today";
        y.setDate(y.getDate() - 1);
        if (d.toDateString() === y.toDateString()) return "Yesterday";
        return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    }

    /* What is typed and not saved in a box (composer.js), per conversation
       and question ("new" for a new question's): kept so a restart keeps it,
       and shown in the list. */
    function draftKey(sid, name) { return sid && name != null ? DRAFT + sid + ":" + name : null; }

    function draft(sid, name) {
        var k = draftKey(sid, name);
        try { return ((k && localStorage.getItem(k)) || "").trim(); } catch (e) { return ""; }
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

    return { el: el, button: button, glyph: glyph, icon: icon, pill: pill, reads: reads, layout: layout,
        time: time, when: when, day: day, draftKey: draftKey, draft: draft, unread: unread, markSeen: markSeen,
        LABEL: LABEL, STATES: STATES };
})();
