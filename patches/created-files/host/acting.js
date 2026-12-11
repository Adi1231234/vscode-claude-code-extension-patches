/* What the dialog's buttons do to a chat's files. Only what that chat lists right
   now, read afresh, can be acted on. Made by live.js, which hands over how to send
   the chat's panels a fresh list (refresh) or one extra fact (deliver). */
globalThis.__ccCFActing = globalThis.__ccCFActing || function (refresh, deliver) {
    var L = globalThis.__ccCFReader;
    var A = globalThis.__ccCFActions;

    /* A folder the chat made whole goes to the Recycle Bin whole, unless another chat
       or a process outside every chat made something inside it (a hole): that is
       never the chat's to delete, so such a folder stays. */
    function deletable(data, paths) {
        var listed = new Map(data.files.map(function (f) { return [f.path.toLowerCase(), f]; }));
        return paths.filter(function (p) {
            var f = listed.get(p.toLowerCase());
            return !(f && f.dir && data.holesUnder(f.path) > 0);
        });
    }

    /* wanted: the paths the user picked, or null for every listed file. */
    function act(id, wanted, run) {
        L.read(id, { paths: wanted === null ? "all" : wanted }).then(function (data) {
            var listed = new Map(data.files.map(function (f) { return [f.path.toLowerCase(), f.path]; }));
            var paths = wanted === null ? Array.from(listed.values()) :
                wanted.map(function (p) { return listed.get(String(p).toLowerCase()); }).filter(Boolean);
            return paths.length ? run(paths, data) : undefined;
        }).catch(function () {});
    }

    /* After a move the moved files are looked at again. kept: the folders left for a hole in them. */
    function moved(id, paths, kept) {
        return function (failed) { refresh(id, { failed: failed, kept: kept }, { paths: paths }); };
    }

    function trash(id, data, paths) {
        var ok = deletable(data, paths);
        return A.trash(ok).then(moved(id, ok, paths.length - ok.length));
    }

    /* The user confirmed one exact list. If the chat has changed it since, nothing is
       moved: the fresh list goes back to the dialog, which asks again. What is moved
       is that same fresh list, so a file the chat makes in between is never in it. */
    function removeAll(id, confirmed) {
        L.read(id, { paths: "all" }).then(function (data) {
            if (data.list !== confirmed || data.checking > 0) { refresh(id, { failed: 0 }); return; }
            return trash(id, data, data.files.map(function (f) { return f.path; }));
        }).catch(function () { refresh(id, { failed: 0 }); });
    }

    /* The paths directly in one folder of the tree the dialog shows (paths: null when it
       has none). Only the panel that asked hears, and only once the clipboard took them. */
    function copyItems(id, paths, key, wv) {
        if (!paths) { deliver(id, { copiedFor: key, copyFailed: true }, wv); return; }
        A.copy(paths).then(function () { deliver(id, { copiedFor: key, copiedItems: paths.length }, wv); },
            function () { deliver(id, { copiedFor: key, copyFailed: true }, wv); });
    }

    return {
        copyItems: copyItems,
        reveal: function (id, p) { act(id, [p], function (paths) { A.reveal(paths[0]); }); },
        copyAll: function (id) {
            act(id, null, function (paths) {
                return A.copy(paths).then(function () { deliver(id, { copied: paths.length }); });
            });
        },
        remove: function (id, p) { act(id, [p], function (paths, data) { return trash(id, data, paths); }); },
        removeAll: removeAll
    };
};
