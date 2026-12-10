/* One chat's created files, kept up to date as its records grow. The same as
   adi-tools' packages/created-files/chatFiles.mjs; change the two together.

   What its state file says is listed as it is: the recorder follows every delete
   and move through the change journal, so nothing is looked at on disk. A file only
   another record names (a scratchpad, a transcript: a chat older than its
   recording) is looked at once: when a line is about it, or newest first as far as
   asked (verify), so the first rows show long before the 60,000th file is looked
   at. On Windows a look opens the file: 65,000 of them were 25 s of processor time
   (measured 2026-11-19). The caller looks at the files it shows again (paths). What
   git tracks is filtered again over every row only when its answers may have
   changed (a commit, a repository the chat's git made: newRepos.js).

   What the chat made is read from `source` (sources.js): read() and a replay. */
globalThis.__ccCFFiles = globalThis.__ccCFFiles || (function () {
    var fsp = globalThis.__ccCFFs.promises;
    var still = globalThis.__ccCFStillTheChats;
    var I = globalThis.__ccCFInternal;
    var T = globalThis.__ccCFTracked;
    var NR = globalThis.__ccCFNewRepos;
    var LR = globalThis.__ccCFListedRows;
    var STAT_BATCH = 64;

    function newestFirst(a, b) { return a.t === b.t ? 0 : a.t < b.t ? 1 : -1; }

    /* The rows whose file is on disk and still the one the chat made, and each such file's size now (the look reads it for free). */
    async function onDisk(events, start) {
        var found = new Map(), sizes = new Map(), wanted = events.filter(function (e) { return !I.isInternal(e.path); });
        for (var i = 0; i < wanted.length; i += STAT_BATCH) {
            var batch = wanted.slice(i, i + STAT_BATCH);
            var stats = await Promise.all(batch.map(function (e) {
                return fsp.stat(e.path, { bigint: true }).catch(function () { return null; });
            }));
            batch.forEach(function (e, j) {
                if (!stats[j] || !still(e, stats[j], start)) return;
                found.set(e.path.toLowerCase(), e);
                sizes.set(e.path.toLowerCase(), Number(stats[j].size));
            });
        }
        return { found: found, sizes: sizes };
    }

    /* What the filter keeps: files by what git tracks, a folder the chat made by what git tracks under it. */
    async function allowed(scope, current) {
        var files = [], folders = [];
        scope.forEach(function (k) { var r = current(k); if (r) (r.dir ? folders : files).push(r.path); });
        var kept = (await T.drop(files)).concat(await T.keepFolders(folders));
        return new Set(kept.map(function (p) { return p.toLowerCase(); }));
    }

    function chat(source) {
        var read = false, version = null, queue = Promise.resolve(), newRepos = NR.seen();
        var unknown = [];   // lower-cased paths only another record names, not looked at yet, oldest first
        var rows = LR.create();
        var me = {
            /* A new array only when the list changes, so the tree is made once per change. */
            files: function () { return rows.all(); },
            paths: function () { return rows.paths(); },
            count: function () { return rows.count(); },
            bytes: function () { return rows.bytes(); },
            gaps: function () { return source.gaps(); },
            spawns: function () { return source.replay.spawns || new Map(); },
            unrecorded: function () { return !!(source.unrecorded && source.unrecorded()); },
            pending: function () { return unknown.length; },
            /* How many things another chat or a process outside every chat made inside
               this folder of the chat's: never moved with it. */
            holesUnder: function (dir) {
                var key = String(dir).toLowerCase() + "\\", n = 0;
                source.replay.holes.forEach(function (h) { if (h.path.toLowerCase().indexOf(key) === 0) n++; });
                return n;
            }
        };

        /* Records read from their start: the state's rows are taken at once, every other file is queued to be looked at. */
        function startOver(alive) {
            var keys = new Set(rows.keys()), others = [];   // so whatever was listed is looked at again, and taken off if it went
            for (var kv of alive.entries()) {
                if (LR.fromState(kv[1])) keys.add(kv[0]);
                else others.push(kv);
            }
            unknown = others.sort(function (a, b) { return newestFirst(b[1], a[1]); }).map(function (kv) { return kv[0]; });
            return keys;
        }

        async function refresh(paths, verify, again) {
            var touched = await source.read(again), replay = source.replay, alive = replay.alive;
            T.forget(newRepos(replay.repos));   // its version moves (below)
            var keys = touched && read ? touched : startOver(alive);
            read = true;
            paths.forEach(function (p) { keys.add(String(p).toLowerCase()); });
            while (verify-- > 0 && unknown.length) keys.add(unknown.pop());
            var all = Array.from(keys).map(function (k) { return alive.get(k); }).filter(Boolean);
            var seen = await onDisk(all.filter(function (r) { return !LR.fromState(r); }), replay.start);
            var looked = seen.found, sizes = seen.sizes;
            all.forEach(function (r) {
                if (!LR.fromState(r) || I.isInternal(r.path)) return;
                looked.set(r.path.toLowerCase(), r);
                sizes.set(r.path.toLowerCase(), r.size);
            });
            /* Not the chat's file any more: another record lets go of it once it is quiet about it. */
            keys.forEach(function (k) { if (!looked.has(k) && alive.has(k)) replay.letGo(k); });
            var v = await T.version();
            var scope = v === version ? keys : new Set(Array.from(keys).concat(Array.from(rows.keys())));
            version = v;
            /* On disk and still the chat's: as just looked at, or as listed for the rows not looked at now. */
            function current(k) { return keys.has(k) ? looked.get(k) : rows.get(k); }
            var kept = await allowed(scope, current);
            /* Git tracks it: real work, never listed. */
            scope.forEach(function (k) { if (current(k) && !kept.has(k)) replay.letGo(k); });
            return rows.apply(scope, kept, current, sizes);
        }

        /* Calls run one after another: two at once would read the same lines twice. */
        me.refresh = function (opts) {
            var o = opts || {};
            var run = queue.then(function () { return refresh(o.paths || [], o.verify === undefined ? Infinity : o.verify, !!o.again); });
            queue = run.catch(function () {});
            return run;
        };
        return me;
    }

    return { chat: chat };
})();
