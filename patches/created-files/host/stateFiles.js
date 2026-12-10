/* Where the recorder keeps each chat's state (adi-tools,
   resources/createdFiles/OWNERSHIP.md "On disk"): <id>.jsonl in
   %ProgramData%\AdiTools\created-files, which only administrators can write and
   every user can read. And when recording began on this machine: the earliest
   `since` of any state file (an imported chat keeps the start of its old ledger
   there). The same as adi-tools' packages/created-files/ownership/state.mjs and
   recordingSince.mjs; change them together. */
globalThis.__ccCFStateFiles = globalThis.__ccCFStateFiles || (function () {
    var fsp = globalThis.__ccCFFs.promises;
    var path = require("path");
    var LINE = 1024;
    var DIR = path.join(process.env.ProgramData || "C:\\ProgramData", "AdiTools", "created-files");
    var since = null;

    function of(sessionId) { return path.join(DIR, sessionId + ".jsonl"); }

    async function firstTime(file) {
        var h = await fsp.open(file, "r").catch(function () { return null; });
        if (!h) return Infinity;
        try {
            var buf = Buffer.alloc(LINE), got = await h.read(buf, 0, LINE, 0);
            var first = JSON.parse(buf.toString("utf8", 0, got.bytesRead).split("\n")[0]);
            var t = Date.parse(first.since || first.t);
            return isFinite(t) ? t : Infinity;
        } catch (e) { return Infinity; } finally { await h.close(); }
    }

    /* Kept once known. */
    async function recordingSince() {
        if (since !== null) return since;
        var names = (await fsp.readdir(DIR).catch(function () { return []; })).filter(function (n) { return /[.]jsonl$/i.test(n); });
        var t = Math.min.apply(null, [Infinity].concat(await Promise.all(names.map(function (n) { return firstTime(path.join(DIR, n)); }))));
        if (isFinite(t)) since = t;
        return t;
    }

    return { DIR: DIR, of: of, recordingSince: recordingSince };
})();
