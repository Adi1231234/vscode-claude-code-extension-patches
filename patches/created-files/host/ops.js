/* What a panel asks about the chat it follows, once it has subscribed (live.js
   takes the subscribe itself): what its dialog shows, and what to do with a
   path. Every change to what the dialog shows is answered to that panel alone. */
globalThis.__ccCFOps = function (refresh, deliver, acting) {
    var V = globalThis.__ccCFViews;

    function show(id, wv) { deliver(id, null, wv); }

    return function (id, msg, wv) {
        if (msg.op === "refresh") refresh(id, null, { again: true });
        else if (msg.op === "view") { V.setOpen(wv, msg.open); if (msg.open) show(id, wv); }
        else if (msg.op === "toggle") { V.toggle(wv, msg.key); show(id, wv); }
        else if (msg.op === "more") { V.more(wv, msg.key); show(id, wv); }
        else if (msg.op === "agent") { V.pick(wv, msg.key); show(id, wv); }
        else if (msg.op === "reveal") acting.reveal(id, msg.path);
        else if (msg.op === "copyAll") acting.copyAll(id);
        else if (msg.op === "copyItems") acting.copyItems(id, V.itemsOf(id, msg.path), String(msg.key), wv);
        else if (msg.op === "delete") acting.remove(id, msg.path);
        else if (msg.op === "deleteAll") acting.removeAll(id, msg.list);
    };
};
