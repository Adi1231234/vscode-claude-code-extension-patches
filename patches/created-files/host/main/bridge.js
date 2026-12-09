/* The panels' line to the created-files thread (worker.js), on the extension host's
   thread. It only passes messages along and does what only the editor can
   (editor.js), so nothing here grows with a chat's files.

   Each panel goes to the thread as a number. The thread may end and start again;
   the new one is then told what each panel said that it still shows: the chat it
   follows, and everything its dialog was told since that chat became the one
   (open or closed, the folders opened, the pages shown, the agent picked). The
   panel says the same chat again on every reconnect, which changes none of it. */
globalThis.__ccCF = globalThis.__ccCF || (function () {
    var thread = globalThis.__ccCFWorker, editor = globalThis.__ccCFEditor;
    var numbers = new WeakMap(), panels = new Map(), known = new WeakSet(), next = 0;
    var DOES = { reveal: true, copy: true, trash: true };
    var SHOWN = { view: true, toggle: true, more: true, agent: true };

    /* panels: number -> { webview, said: { subscribe, shown: [messages, in order] } }. */
    function numberOf(view) {
        var wv = view.webview, n = numbers.get(wv);
        if (!n) {
            numbers.set(wv, (n = ++next));
            panels.set(n, { webview: wv, said: { subscribe: null, shown: [] } });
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
            if (!p.said.subscribe) return;
            told(n, p.said.subscribe);
            p.said.shown.forEach(function (msg) { told(n, msg); });
        });
    });

    /* What the thread keeps for a panel (host/views.js) lasts until it follows another
       chat; then only whether its dialog is open carries over (views.js forgetShown). */
    function remember(said, msg) {
        if (msg.op === "subscribe") {
            if (!said.subscribe || said.subscribe.sessionId !== msg.sessionId) {
                said.shown = said.shown.filter(function (m) { return m.op === "view"; }).slice(-1);
            }
            said.subscribe = msg;
        } else if (SHOWN[msg.op] && said.subscribe) {   // before a chat the thread ignores it too (live.js)
            // open or closed, and the agent picked, are each one setting: the newest says it
            if (msg.op === "view" || msg.op === "agent") said.shown = said.shown.filter(function (m) { return m.op !== msg.op; });
            said.shown.push(msg);
        }
    }

    function handle(msg, view) {
        if (!msg || msg.type !== "ccCF" || !view) return false;
        var n = numberOf(view);
        thread.wake();   // first: a thread it starts is told what was said before this, not this twice
        remember(panels.get(n).said, msg);
        told(n, msg);
        return true;
    }

    return { handle: handle };
})();
