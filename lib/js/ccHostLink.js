/* Shared webview runtime: a patch's line to its host half.

   __ccHostLink(type) sends a message down the app's own channel
   (session.connection.value.send), so nothing goes near acquireVsCodeApi, and
   hears the host's answers: window 'message' events whose data has that type.
   One listener per line fans them out to whoever asked.

   created-files ("ccCFData") and question-threads ("ccQTData") each keep one. */
window.__ccHostLink = window.__ccHostLink || function (type) {
    var cbs = [];
    var listening = false;

    function listen() {
        if (listening) return;
        listening = true;
        window.addEventListener("message", function (ev) {
            var m = ev && ev.data;
            if (!m || m.type !== type) return;
            for (var i = 0; i < cbs.length; i++) { try { cbs[i](m); } catch (e) {} }
        });
    }

    /* false when the store has no line to the host yet. */
    function send(store, msg) {
        listen();
        try {
            var c = store && store.connection && store.connection.value;
            if (!c || typeof c.send !== "function") return false;
            c.send(msg);
            return true;
        } catch (e) { return false; }
    }

    function onData(cb) { listen(); cbs.push(cb); }

    return { send: send, onData: onData };
};
