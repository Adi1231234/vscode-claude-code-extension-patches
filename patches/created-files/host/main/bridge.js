/* The panels' line to the created-files thread (worker.js), on the extension host's
   thread. It only passes messages along and does what only the editor can
   (editor.js), so nothing here grows with a chat's files.

   Each panel goes to the thread as a number. The thread may end and start again;
   what each panel last said it follows and whether its dialog is open is then
   told to the new one. */
globalThis.__ccCF = globalThis.__ccCF || (function () {
    var thread = globalThis.__ccCFWorker, editor = globalThis.__ccCFEditor;
    var numbers = new WeakMap(), panels = new Map(), known = new WeakSet(), next = 0;
    var DOES = { reveal: true, copy: true, trash: true };

    /* panels: number -> { webview, said: { subscribe, view } }. */
    function numberOf(view) {
        var wv = view.webview, n = numbers.get(wv);
        if (!n) {
            numbers.set(wv, (n = ++next));
            panels.set(n, { webview: wv, said: {} });
        }
        if (!known.has(view)) {
            known.add(view);
            view.onDidDispose(function () {
                numbers.delete(wv);
                panels.delete(n);
                thread.send({ kind: "gone", view: n });
            });
        }
        return n;
    }

    function post(m) {
        var p = panels.get(m.view);
        if (!p) return;
        try { Promise.resolve(p.webview.postMessage(m.msg)).catch(function () {}); } catch (e) {}
    }

    function act(m, reply) {
        function answer(x) { reply(Object.assign({ kind: "acted", call: m.call }, x)); }
        if (!DOES[m.fn]) { answer({ error: "no such action" }); return; }
        Promise.resolve().then(function () { return editor[m.fn](m.arg); }).then(
            function (result) { answer({ result: result }); },
            function (e) { answer({ error: String(e && e.message || e) }); });
    }

    function told(n, msg) { thread.send({ kind: "msg", view: n, msg: msg }); }

    thread.connect(function (m, reply) {
        if (m.kind === "post") post(m);
        else if (m.kind === "act") act(m, reply);
    }, function () {
        panels.forEach(function (p, n) {
            if (p.said.subscribe) told(n, p.said.subscribe);
            if (p.said.view) told(n, p.said.view);
        });
    });

    function handle(msg, view) {
        if (!msg || msg.type !== "ccCF" || !view) return false;
        var n = numberOf(view), said = panels.get(n).said;
        if (msg.op === "subscribe") { delete said.view; said.subscribe = msg; }
        else if (msg.op === "view") said.view = msg;
        thread.wake();
        told(n, msg);
        return true;
    }

    return { handle: handle };
})();
