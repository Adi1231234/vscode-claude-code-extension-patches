/* question-threads: the person's messages already handed to Claude whose
   "told" event is not saved yet.

   A message is handed to Claude through the chat's send, then a told event
   says so. Were that told lost - the host could not write it, the line to it
   was down, the panel was rebuilt in between - the message would still look
   unsent and be handed to Claude a second time. So it is owed here first, in
   localStorage, which every panel of every window shares and a reload keeps,
   and its told is asked for until the host answers that it is saved. A
   message owed is never handed out again (deliver.js). The told's id is
   fixed by the message's, so asking twice writes one event. */
window.__ccQTOwed = window.__ccQTOwed || (function () {
    var S = window.__ccQTState, KEY = "cc-qt-owed", PREFIX = "told-";
    var asked = new Set();   // owed here and asked for, no answer yet

    function all() {
        try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { return {}; }
    }

    function put(map) {
        try {
            if (Object.keys(map).length) localStorage.setItem(KEY, JSON.stringify(map));
            else localStorage.removeItem(KEY);
        } catch (e) {}
    }

    function has(id) { return Object.prototype.hasOwnProperty.call(all(), id); }

    function paid(id) {
        var map = all();
        if (!Object.prototype.hasOwnProperty.call(map, id)) return;
        delete map[id];
        put(map);
    }

    /* Asks the host for every owed told not asked for yet. */
    function tell() {
        var map = all();
        Object.keys(map).forEach(function (id) {
            if (asked.has(id)) return;
            if (S.send({ op: "told", id: PREFIX + id, ids: [id], sessionId: map[id] })) asked.add(id);
        });
    }

    /* Message id went to Claude in conversation sid. */
    function owe(id, sid) {
        var map = all();
        map[id] = sid;
        put(map);
        tell();
    }

    S.onResult(function (id, error) {
        if (id.indexOf(PREFIX) !== 0) return;
        var msg = id.slice(PREFIX.length);
        asked.delete(msg);
        if (!error) paid(msg);   // a failed one is asked again on the next change
    });
    S.onChange(function (state) {
        state.threads.forEach(function (t) {
            t.messages.forEach(function (m) { if (m.told && has(m.id)) paid(m.id); });
        });
        tell();
    });
    if (window.__ccSession) window.__ccSession.on("connection", tell);

    return { owe: owe, has: has };
})();
