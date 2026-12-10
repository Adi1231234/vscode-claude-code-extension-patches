/* Which sessions are starred, as the panel knows it.

   The list itself lives with the host (host/star.js keeps it in a file of its
   own): a panel's own storage is shared only by panels of one view type, and
   the sidebar and an editor tab are two (README). The host
   sends the whole list to every panel - when the panel first talks to it, when
   one asks, and whenever it changes, in any window - and a star clicked here
   goes to the host as one change, never as a whole list, so two windows
   cannot undo each other's stars.

   Nothing here runs while the bundle evaluates but this listener. */
window.__ccStar = window.__ccStar || (function () {
    var CH = "__ccstar";
    var ids = new Set();
    var loaded = false;
    var version = 0;
    var subs = new Set();

    function notify() {
        version++;
        subs.forEach(function (fn) {
            try { fn(); } catch (e) {}
        });
    }

    function sameAs(next) {
        if (next.size !== ids.size) return false;
        var same = true;
        next.forEach(function (id) { if (!ids.has(id)) same = false; });
        return same;
    }

    function receive(list) {
        var next = new Set(list.filter(function (id) { return typeof id === "string"; }));
        if (loaded && sameAs(next)) return;
        ids = next;
        loaded = true;
        notify();
    }

    window.addEventListener("message", function (ev) {
        var m = ev && ev.data;
        if (m && m.type === CH && m.op === "ids" && Array.isArray(m.ids)) receive(m.ids);
    });

    function post(c, msg) {
        if (c && typeof c.send === "function") c.send(Object.assign({ type: CH }, msg));
    }

    /* The panel's connection is the app's own back-channel to the host. A
       session shows it once it runs; a listed one that never ran hands it out
       through its provider, which resolves to the same connection. */
    function send(session, msg) {
        try {
            var now = session && session.connection && session.connection.value;
            if (now) {
                post(now, msg);
                return true;
            }
            if (!session || typeof session.connectionProvider !== "function") return false;
            Promise.resolve(session.connectionProvider()).then(function (c) { post(c, msg); }, function () {});
            return true;
        } catch (e) {
            return false;
        }
    }

    /* The list, asked through the first session that can reach the host. */
    function ask(sessions) {
        var list = sessions || [];
        for (var i = 0; i < list.length; i++) {
            if (send(list[i], { op: "get" })) return;
        }
    }

    /* Shown at once, then confirmed by the host's next list. */
    function toggle(session) {
        var id = session.sessionId.value;
        var on = !ids.has(id);
        if (!send(session, { op: "star", id: id, on: on })) return;
        if (on) ids.add(id);
        else ids.delete(id);
        notify();
    }

    function on(fn) {
        subs.add(fn);
        return function () { subs.delete(fn); };
    }

    return {
        /* Until the host has answered, nothing of ours is drawn: a star a
           host without this patch would drop is worse than no star. */
        ready: function () { return loaded; },
        has: function (id) { return ids.has(id); },
        version: function () { return version; },
        ask: ask,
        toggle: toggle,
        on: on
    };
})();
