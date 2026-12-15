/* question-threads host: which panel sends each of the person's messages
   into the chat, so that two panels on one conversation never both do.

   A message goes to the panel it was written in. One whose panel is gone
   goes to the first panel showing that conversation now - which is also how
   a message left unsent across a restart finds a sender. One still not told
   LEASE_MS after it was handed out (that panel failed, or is stuck) goes to
   another panel showing it, or back to the same one when it is alone. Within one window only: two windows on one
   conversation each have a host of their own. */
globalThis.__ccQTSenders = (function () {
    var LEASE_MS = 30000;
    var owners = new Map();   // message id -> { webview, at }

    function mine(id, webview) { owners.set(id, { webview: webview, at: Date.now() }); }

    function gone(webview) {
        owners.forEach(function (o, id) { if (o.webview === webview) owners.delete(id); });
    }

    /* After a lease ran out: another panel, if one shows it (that panel may
       be stuck), else the same one again. */
    function next(shown, was) {
        var other = shown.filter(function (w) { return w !== was; });
        return other.length ? other[0] : was;
    }

    /* webview -> the ids it is to send, out of these threads, for the panels
       that show them now (shown, never empty). */
    function plan(threads, shown) {
        var out = new Map(), now = Date.now();
        threads.forEach(function (t) {
            t.messages.forEach(function (m) {
                if (m.from !== "adi") return;
                if (m.told) { owners.delete(m.id); return; }
                var o = owners.get(m.id);
                if (!o || shown.indexOf(o.webview) < 0) owners.set(m.id, (o = { webview: shown[0], at: now }));
                else if (now - o.at > LEASE_MS) owners.set(m.id, (o = { webview: next(shown, o.webview), at: now }));
                if (!out.has(o.webview)) out.set(o.webview, []);
                out.get(o.webview).push(m.id);
            });
        });
        return out;
    }

    return { mine: mine, gone: gone, plan: plan };
})();
