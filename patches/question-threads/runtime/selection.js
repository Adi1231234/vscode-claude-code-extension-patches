/* Which question the Questions view shows, and whether it counts as read.

   A question is always shown: the one the person opened last (kept per
   conversation in localStorage, which every panel shares), else the first
   listed - and while the view stays open the one shown already, since the
   list's order changes under it as states change. Shown so is not read:
   Claude's replies there keep their unread dot until the person picks the
   question or acts in it. A question just opened from New question is not
   in the list for a moment; it stays the one chosen meanwhile. */
window.__ccQTSelection = window.__ccQTSelection || (function () {
    var S = window.__ccQTState, LAST = "cc-qt-last:";
    var shown = null, read = false;

    function last(s) {
        try { return localStorage.getItem(LAST + s.sid); } catch (e) { return null; }
    }

    function remember(id) {
        try { localStorage.setItem(LAST + S.get().sid, id); } catch (e) {}
    }

    /* The first question the list shows, or with none shown the first of all. */
    function first(s) {
        var L = window.__ccQTList;
        return L.order(s)[0] || L.order(s, true)[0] || null;
    }

    /* The question to show in state s now. */
    function current(s) {
        var want = last(s);
        var id = S.thread(want) ? want : S.thread(shown) ? shown : first(s);
        var pending = want && want === shown && !S.thread(want);   // just opened, not listed yet
        if (id !== shown && !pending) { shown = id; read = false; }
        return id;
    }

    /* The person opened question id. */
    function pick(id) {
        remember(id);
        shown = id;
        read = true;
    }

    /* The person acted in the question shown; true when that changed anything. */
    function engage() {
        if (read || !shown) return false;
        pick(shown);
        return true;
    }

    return {
        current: current,
        pick: pick,
        engage: engage,
        unchosen: function () { shown = null; read = false; },   // the view opened again: by the rule above
        isRead: function (id) { return read && id === shown; }
    };
})();
