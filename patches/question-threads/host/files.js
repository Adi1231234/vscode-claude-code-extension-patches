/* question-threads host: the questions' event files, read and added to.

   The same folder the mod writes in (mod/hooks/store.js):
   %LOCALAPPDATA%\claude-code-patches\question-threads\<sid>, outside the
   extension (an update replaces that whole) and outside every worktree.
   Every event is a file of its own, written once (derive.js); the host
   writes only adi.*, the person's side, and never changes a file.

   A new file is written beside its name, then renamed onto it, so a reader
   never sees half an event; an anti-virus scan holding the new file for a
   moment can refuse the rename on Windows, so it is tried again for about a
   second. Reads are async, and each file is read once (it never changes):
   the extension host's one thread is every extension's. Adds take turns, so
   each is stamped after the one before. */
globalThis.__ccQTFiles = (function () {
    var fs = require("fs"), path = require("path"), os = require("os");
    var SID = /^[0-9A-Za-z-]{8,64}$/, NAME = /^(claude|adi)\.[0-9A-Za-z-]+\.json$/;
    var known = new Map();   // file -> event
    var turn = Promise.resolve();

    function folder() {
        var base = process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share");
        return path.join(base, "claude-code-patches", "question-threads");
    }

    /* A session id names a folder, so only one that looks like one does. */
    function valid(sid) { return typeof sid === "string" && SID.test(sid); }

    /* One event; null for a file that does not parse (not ours to mend). */
    async function event(file) {
        if (!known.has(file)) {
            var text = await fs.promises.readFile(file, "utf8");
            try { known.set(file, JSON.parse(text)); } catch (e) { return null; }
        }
        return known.get(file);
    }

    /* Both sides' events; none while the session has no folder yet. */
    async function events(sid) {
        var dir = path.join(folder(), sid), out = { claude: [], adi: [] }, names;
        try { names = await fs.promises.readdir(dir); }
        catch (e) { if (e.code === "ENOENT") return out; throw e; }
        names = names.filter(function (n) { return NAME.test(n); });
        var read = await Promise.all(names.map(function (n) { return event(path.join(dir, n)); }));
        names.forEach(function (n, i) { if (read[i]) out[n.split(".")[0]].push(read[i]); });
        return out;
    }

    async function threads(sid) {
        var ev = await events(sid);
        return globalThis.__ccQTDerive.threads(ev.claude, ev.adi);
    }

    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    async function place(file, text) {
        var temp = file + ".cc-new";
        await fs.promises.mkdir(path.dirname(file), { recursive: true });
        await fs.promises.writeFile(temp, text, "utf8");
        for (var i = 0; ; i++) {
            try { await fs.promises.rename(temp, file); return; }
            catch (e) {
                if (i < 10 && (e.code === "EPERM" || e.code === "EBUSY" || e.code === "EACCES")) { await sleep(100); continue; }
                await fs.promises.unlink(temp).catch(function () {});
                throw e;
            }
        }
    }

    /* Writes one event of the person's (fields without `at`), stamped after
       every event of the session; resolves with it. An id already written is that event: a
       write asked twice never changes what the first one wrote. */
    function add(sid, fields) {
        var run = turn.then(async function () {
            var ev = await events(sid), file = path.join(folder(), sid, "adi." + fields.id + ".json");
            var had = ev.adi.filter(function (x) { return x.id === fields.id; })[0];
            if (had) return had;
            var e = Object.assign({ at: globalThis.__ccQTDerive.stamp(ev.adi.concat(ev.claude)) }, fields);
            await place(file, JSON.stringify(e));
            known.set(file, e);
            return e;
        });
        turn = run.catch(function () {});
        return run;
    }

    return { folder: folder, valid: valid, threads: threads, add: add };
})();
