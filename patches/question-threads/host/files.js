/* question-threads host: the questions files, read and written.

   The same folder the mod writes in (mod/hooks/store.js):
   %LOCALAPPDATA%\claude-code-patches\question-threads, outside the extension
   (an update replaces that whole) and outside every worktree. The host writes
   only <sid>.adi.json, the person's side; <sid>.claude.json is the mod's.

   A write replaces the file whole: written beside it, then renamed over it,
   so neither reader ever sees half a file. A rename onto a file another
   process has open for a moment (the mod reading it) can be refused on
   Windows, so it is tried again for about a second. Writes take turns. */
globalThis.__ccQTFiles = (function () {
    var fs = require("fs"), path = require("path"), os = require("os");
    var SID = /^[0-9A-Za-z-]{8,64}$/;
    var turn = Promise.resolve();

    function folder() {
        var base = process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share");
        return path.join(base, "claude-code-patches", "question-threads");
    }

    /* A session id names a file, so only one that looks like one does. */
    function valid(sid) { return typeof sid === "string" && SID.test(sid); }

    function file(sid, side) { return path.join(folder(), sid + "." + side + ".json"); }

    /* A missing file is no events; one that does not parse throws, so that
       nothing is ever written over it. */
    function events(sid, side) {
        var text;
        try { text = fs.readFileSync(file(sid, side), "utf8"); }
        catch (e) { if (e.code === "ENOENT") return []; throw e; }
        var data = JSON.parse(text);
        return Array.isArray(data.events) ? data.events : [];
    }

    function threads(sid) {
        return globalThis.__ccQTDerive.threads(events(sid, "claude"), events(sid, "adi"));
    }

    function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    async function replace(target, text) {
        var temp = target + ".cc-new";
        await fs.promises.mkdir(path.dirname(target), { recursive: true });
        await fs.promises.writeFile(temp, text, "utf8");
        for (var i = 0; ; i++) {
            try { await fs.promises.rename(temp, target); return; }
            catch (e) { if (i >= 10 || (e.code !== "EPERM" && e.code !== "EBUSY" && e.code !== "EACCES")) throw e; }
            await sleep(100);
        }
    }

    /* fn(events) changes the person's list in place; saved once it returns. */
    function change(sid, fn) {
        var run = turn.then(async function () {
            var list = events(sid, "adi");
            if (fn(list) === false) return;
            await replace(file(sid, "adi"), JSON.stringify({ events: list }, null, 1));
        });
        turn = run.catch(function () {});
        return run;
    }

    return { folder: folder, valid: valid, threads: threads, change: change };
})();
