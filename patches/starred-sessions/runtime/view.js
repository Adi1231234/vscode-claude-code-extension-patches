/* What the session list asks of the store. The list keeps one tab state,
   "local" / "remote", and every check of its own reads the side it gives
   (Local or Cloud). Starred is a third tab on the Local side: rename,
   archive, groups and search all work on it as on Local, it only shows fewer
   sessions. */
(function (S) {
    var TAB = "starred";

    /* The app's own state and effect hooks, handed over by the list. */
    var hooks = null;

    /* Render the calling component again whenever the stars change. */
    function rerenderOnChange(useState, useEffect) {
        var bump = useState(0)[1];
        useEffect(function () {
            return S.on(function () {
                bump(function (n) { return n + 1; });
            });
        }, []);
    }

    /* At the top of the list: hand the hooks over, render again when the
       stars change, and ask the host for them while no list has come yet.
       A message goes through a session, so the list may have none to ask
       through when it opens; it asks again when its sessions arrive. */
    S.useList = function (useState, useEffect, sessions) {
        hooks = { useState: useState, useEffect: useEffect };
        rerenderOnChange(useState, useEffect);
        useEffect(function () {
            if (!S.ready()) S.ask(sessions);
        }, [sessions]);
    };

    /* A part drawn inside a row follows the stars itself: since 2.1.341 a row
       is memoized and does not render again with the list. Only drawn once
       the list has handed the hooks over, so its hook count never changes. */
    S.hooked = function () { return hooks !== null; };
    S.useStars = function () { rerenderOnChange(hooks.useState, hooks.useEffect); };

    /* The side the list works on: Starred is Local. */
    S.side = function (tab, tabsShown) {
        return tabsShown && tab === "remote" ? "remote" : "local";
    };

    /* The sessions shown. Kept as the same array while nothing changed, so
       the list sees no new value on a render the stars did not cause. */
    var last = { list: null, version: -1, out: null };
    S.pick = function (tab, list) {
        if (tab !== TAB) return list;
        if (last.list === list && last.version === S.version()) return last.out;
        var out = list.filter(function (s) { return S.has(s.sessionId.value); });
        last = { list: list, version: S.version(), out: out };
        return out;
    };

    /* The sessions sorted into the user's groups. On Starred a group with
       nothing starred in it is left out, not drawn empty. */
    S.groups = function (tab, sorted) {
        if (tab !== TAB) return sorted;
        var grouped = sorted.grouped.filter(function (g) { return g.items.length > 0; });
        return grouped.length === sorted.grouped.length ? sorted : Object.assign({}, sorted, { grouped: grouped });
    };

    /* The tab to show when a session opens: the list moves to that session's
       side, but a local one opened from Starred keeps Starred. */
    S.tabFor = function (tab, next) {
        return tab === TAB && next === "local" ? TAB : next;
    };

    S.empty = function (tab, text) {
        return tab === TAB ? "No starred sessions yet" : text;
    };

    S.TAB = TAB;
})(window.__ccStar);
