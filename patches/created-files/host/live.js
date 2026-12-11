/* The panel's back end for created files: it answers the webview's messages and
   pushes a fresh list whenever that chat's state file changes.

   One watch on the state folder for every panel of the window, fanned out to the panels
   that asked about each session id, and open only while a panel is listening. A
   panel leaves when its view is disposed. One read per chat runs at a time (reads.js),
   and a panel hears only of a change. It gets the counts always, and the rows of
   the tree its dialog shows only while
   the dialog is open (views.js): a single npm install is tens of thousands of
   files. What a chat's state file names is listed at once; a chat older than its
   recording answers with the newest files its transcript names looked at, and
   the rest are looked at a batch at a time behind that answer. Acting on a path
   is checked against a fresh read of the chat's list. */
globalThis.__ccCFLive = globalThis.__ccCFLive || (function () {
    var L = globalThis.__ccCFReader, V = globalThis.__ccCFViews, A = globalThis.__ccCFAgents;
    var St = globalThis.__ccCFStatus, SF = globalThis.__ccCFStateFiles, W = globalThis.__ccCFWatch;
    var SETTLE_MS = 500, FIRST_LOOK = 600, BATCH = 2000;
    var byId = new Map(), ofView = new Map();
    var timers = new Map(), latest = new Map();
    var wasRecording = false;

    /* To every panel of the chat, or to `only` that one. */
    function deliver(id, extra, only) {
        var data = latest.get(id), views = byId.get(id);
        if (!data || !views) return;
        var msg = Object.assign({
            type: "ccCFData", sessionId: id, total: data.count, bytes: data.bytes,
            checking: data.checking, incomplete: data.incomplete, unrecorded: data.unrecorded, running: wasRecording, list: data.list
        }, extra);
        // Which agent made each file (agents.js): read only while a dialog shows the chat - it reads the transcripts.
        var targets = only ? [only] : Array.from(views);
        var asked = targets.some(V.isOpen) ? A.groups(id, data).catch(function () { return null; }) : Promise.resolve(null);
        asked.then(function (groups) {
            var agents = groups ? groups.list.map(function (g) { return { key: g.key, label: g.label, type: g.type, count: g.count, bytes: g.bytes }; }) : [];
            targets.forEach(function (wv) {
                V.rowsFor(id, wv, data.files, groups).then(function (shown) {
                    var base = Object.assign({ agents: agents }, msg);
                    wv.post(shown ? Object.assign({ rows: shown.rows, agent: shown.agent }, base) : base);   // none: closed, or newer rows on the way
                    if (shown && shown.unlooked.length) refresh(id, null, { paths: shown.unlooked });
                }, function () { wv.post(msg); });
            });
        });
    }

    /* Nothing a panel shows differs: the list is the same array while it stays the same. */
    function same(a, b) {
        return !!a && a.files === b.files && a.bytes === b.bytes && a.checking === b.checking && a.incomplete === b.incomplete && a.unrecorded === b.unrecorded;
    }

    /* As many files as are listed already, and at least BATCH. Each answer to an
       open dialog builds its tree and its agents again, a walk over every listed
       file: in batches of 2,000, a chat of a million files was walked 500 times and
       had not been read after an hour (measured 2026-12-09). This way it is walked
       about 10 times. */
    function nextBatch(data) { return Math.max(BATCH, data.files.length); }

    /* opts.verify: files not looked at yet to look at now; opts.paths: files to look
       at again (just acted on, or just shown); opts.again: look for files no line
       announces as well (the dialog opened). The panels hear of it when something
       changed, or when there is news for them (extra). */
    var refresh = globalThis.__ccCFReads(function (id, extra, o) {
        if (!byId.has(id)) return null;   // its last panel left meanwhile
        syncRecording();
        var first = !latest.has(id);
        return L.read(id, { verify: first ? FIRST_LOOK : o.verify, paths: o.paths || [], again: !!o.again }).then(function (data) {
            if (!byId.has(id)) return null;
            var before = latest.get(id);
            latest.set(id, data);
            if (extra || !same(before, data)) deliver(id, extra);
            return data.checking > 0 ? { verify: nextBatch(data) } : null;   // the next batch, behind this answer
        });
    });

    function settle(id) {
        if (timers.has(id) || !byId.has(id)) return;
        timers.set(id, setTimeout(function () { timers.delete(id); if (byId.has(id)) refresh(id); }, SETTLE_MS));
    }

    /* Whether the recorder runs is one fact for every chat, so a change goes to all. */
    function syncRecording() {
        var now = St.recording();
        if (now === wasRecording) return;
        wasRecording = now;
        byId.forEach(function (_v, id) { deliver(id); });
    }

    /* The chats' state files, and the recorder's status. */
    function refreshAll() { byId.forEach(function (_v, id) { refresh(id); }); }
    var states = W.folder(SF.DIR, function (name) {
        if (name.slice(-6) === ".jsonl") settle(name.slice(0, -6));
    }, refreshAll, { create: false });
    var status = W.folder(St.DIR, function (name) {
        if (name === "status.json") syncRecording();
    }, refreshAll);
    var folder = {
        ensure: function () { states.ensure(); status.ensure(); },
        stop: function () { states.stop(); status.stop(); }
    };

    function leave(wv) {
        var id = ofView.get(wv);
        ofView.delete(wv);
        var views = id && byId.get(id);
        if (!views) return;
        views.delete(wv);
        if (views.size) return;
        byId.delete(id);
        latest.delete(id);
        L.forget(id);
        V.forget(id);
        A.forget(id);
        if (!byId.size) folder.stop();
    }

    /* wv: the panel as port.js gives it, one object per panel. */
    function subscribe(wv, id) {
        if (ofView.get(wv) !== id) { leave(wv); V.forgetShown(wv); }   // another chat: its own folders open
        if (typeof id !== "string" || !/^[\w-]{1,80}$/.test(id)) return;
        ofView.set(wv, id);
        if (!byId.has(id)) byId.set(id, new Set());
        byId.get(id).add(wv);
        folder.ensure();
        deliver(id, null, wv);   // a chat another panel follows already has an answer
        refresh(id);
    }

    var ask = globalThis.__ccCFOps(refresh, deliver, globalThis.__ccCFActing(refresh, deliver));

    function handle(msg, wv) {
        if (!msg || msg.type !== "ccCF") return;
        var id = ofView.get(wv);
        if (msg.op === "subscribe") subscribe(wv, msg.sessionId);
        else if (id) ask(id, msg, wv);
    }

    /* leave: a panel was closed (host/main/bridge.js hears it, port.js passes it on).
       The watch and the timers end with this thread (host/main/worker.js). */
    return { handle: handle, leave: leave };
})();
