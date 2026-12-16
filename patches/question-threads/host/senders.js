/* question-threads host: which panel sends each of the person's messages
   into the chat, so that two panels on one conversation never both do.

   A message goes to the panel it was written in. One whose panel is gone
   goes to the first panel showing that conversation now - which is also how
   a message left unsent across a restart finds a sender. One still not told
   LEASE_MS after it was handed out (that panel failed, or is stuck) goes to
   a panel showing it that has not had it yet; when every one has, it stays
   where it is (that panel sends it once it can). While such a panel is left,
   plan() says when the lease runs out, so the host asks again then, once.
   Within one window only: two windows on one conversation each have a host
   of their own. */
globalThis.__ccQTSenders = (function () {
    var LEASE_MS = 30000;
    var owners = new Map();   // message id -> { webview, at, had: every panel it went to }

    function give(id, webview, had) {
        var o = { webview: webview, at: Date.now(), had: (had || []).concat([webview]) };
        owners.set(id, o);
        return o;
    }

    function mine(id, webview) { give(id, webview); }

    function gone(webview) {
        owners.forEach(function (o, id) { if (o.webview === webview) owners.delete(id); });
    }

    /* A panel showing it that has not had it yet, or null. */
    function fresh(shown, o) {
        return shown.filter(function (w) { return o.had.indexOf(w) < 0; })[0] || null;
    }

    /* For these threads and the panels that show them now (shown, never
       empty): { send: webview -> the ids it is to send, due: in ms from now,
       when a lease that a fresh panel could take over runs out; 0 for none }. */
    function plan(threads, shown) {
        var send = new Map(), now = Date.now(), due = 0;
        threads.forEach(function (t) {
            t.messages.forEach(function (m) {
                if (m.from !== "adi" || m.held) return;   // held: kept back until the person sends it
                if (m.told) { owners.delete(m.id); return; }
                var o = owners.get(m.id);
                if (!o || shown.indexOf(o.webview) < 0) o = give(m.id, (o && fresh(shown, o)) || shown[0], o && o.had);
                else if (now - o.at > LEASE_MS && fresh(shown, o)) o = give(m.id, fresh(shown, o), o.had);
                if (!send.has(o.webview)) send.set(o.webview, []);
                send.get(o.webview).push(m.id);
                var left = o.at + LEASE_MS - now + 1;
                if (fresh(shown, o) && (!due || left < due)) due = left;
            });
        });
        return { send: send, due: due };
    }

    return { mine: mine, gone: gone, plan: plan };
})();
