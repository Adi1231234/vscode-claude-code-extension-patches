/* Reading what each chat made, from the created-files recorder's state files.

   The recorder (adi-tools, resources/createdFiles) keeps one <sessionId>.jsonl
   per chat in %ProgramData%\AdiTools\created-files (stateFiles.js): what the chat
   made that is still there, kept up to date as files are deleted and moved. Its
   status.json is in the user's profile (status.js). What is listed: not git's or
   the CLI's own, and not tracked by git. A chat a panel shows is followed
   (files.js), so a change costs only its new lines. */
globalThis.__ccCFReader = globalThis.__ccCFReader || (function () {
    var crypto = require("crypto");
    var Files = globalThis.__ccCFFiles;
    var Sources = globalThis.__ccCFSources;

    var chats = new Map(), named = new WeakMap();

    /* Names exactly these paths, so a confirmation can be tied to what it showed.
       files.js hands out a new object only when a path joins or leaves the list (not
       when a size changes), so a number per object names it; the random part keeps a
       name from an earlier thread (host/main/worker.js) from matching. Hashing every
       path did it too, once per change: a chat of a million files changes its list
       once per batch of files looked at, and the hashes alone were 254 s of one read
       (measured 2026-12-09). */
    var PREFIX = crypto.randomBytes(6).toString("hex"), lists = 0;
    function listId(paths) {
        var id = named.get(paths);
        if (!id) named.set(paths, (id = PREFIX + "-" + (++lists)));
        return id;
    }

    function chatOf(id) {
        var c = chats.get(id);
        if (!c) chats.set(id, (c = Files.chat(Sources.of(id))));
        return c;
    }

    /* opts.verify: how many files only a transcript or the scratchpad names, not
       looked at yet, to look at now (newest first); opts.paths: files to look at
       again, or "all" for every listed one (before acting on all of them);
       opts.again: look for files no line announces, in the chat's scratchpad (the
       dialog was opened). */
    async function read(sessionId, opts) {
        var c = chatOf(sessionId), o = opts || {};
        var again = o.paths === "all" ? c.files().map(function (e) { return e.path; }) : o.paths;
        await c.refresh({ paths: again || [], verify: o.verify || 0, again: !!o.again });
        return {
            files: c.files(), list: listId(c.paths()), count: c.count(), bytes: c.bytes(),
            incomplete: c.gaps().length > 0, unrecorded: c.unrecorded(), checking: c.pending(),
            spawns: c.spawns(), holesUnder: c.holesUnder
        };
    }

    /* No panel shows this chat any more: what was kept about it goes. */
    function forget(sessionId) { chats.delete(sessionId); }

    return { read: read, forget: forget };
})();
