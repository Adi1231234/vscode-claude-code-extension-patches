/* Which repository each folder is in, for tracked.js: kept between calls, since
   asking afresh every time cost about a second for a chat's 60,000 files
   (measured). The same rule as adi-tools/packages/created-files/tracked.mjs. */
globalThis.__ccCFOwners = globalThis.__ccCFOwners || (function () {
    var fsp = globalThis.__ccCFFs.promises;   // the folders walked are any a chat wrote in, a *.asar one included
    var path = require("path");
    var MAX_FOLDERS = 100000, FOLDERS_PER_SLICE = 256;
    var owners = new Map();

    function statOf(p) { return fsp.stat(p).catch(function () { return null; }); }

    /* What git itself accepts: a stray empty .git folder is not a repository, and
       taking it for one hid every file below it (a C:\.git hid the whole drive). */
    async function kindOf(dir) {
        var git = await statOf(path.join(dir, ".git"));
        if (git && git.isFile()) return "repository";   // a worktree's link file
        if (git && (await statOf(path.join(dir, ".git", "HEAD"))) && (await statOf(path.join(dir, ".git", "objects")))) return "repository";
        var parts = await Promise.all(["HEAD", "objects", "refs"].map(function (n) { return statOf(path.join(dir, n)); }));
        return parts.every(Boolean) ? "bare" : null;
    }

    function ownerOf(dir) {
        if (owners.has(dir)) return owners.get(dir);
        var found = kindOf(dir).then(function (kind) {
            if (kind) return { root: dir, kind: kind };
            var up = path.dirname(dir);
            return up === dir ? null : ownerOf(up);
        });
        owners.set(dir, found);
        return found;
    }

    /* folder -> { root, kind } or null, for the folder of each path: asked once per
       folder and a slice of folders at a time. One promise per path, all awaited
       together, stopped the editor's thread for minutes once a chat listed a million
       files: Promise.all over 2 million settled promises takes 1.2 s, over 2.5
       million it had not ended after 90 s (measured 2026-12-09, Node 22). */
    async function of(paths) {
        if (owners.size > MAX_FOLDERS) owners.clear();
        var byDir = new Map();
        paths.forEach(function (p) { byDir.set(path.dirname(p), null); });
        var dirs = Array.from(byDir.keys());
        for (var i = 0; i < dirs.length; i += FOLDERS_PER_SLICE) {
            var slice = dirs.slice(i, i + FOLDERS_PER_SLICE);
            var found = await Promise.all(slice.map(ownerOf));
            slice.forEach(function (d, j) { byDir.set(d, found[j]); });
        }
        return byDir;
    }

    /* Forgets what is known of these folders and every folder under them, in one
       pass: a chat's ledger can hold thousands of `repo` lines (3,251 in one,
       2026-12-09). */
    function forget(unders) {
        var keys = new Set(unders.map(function (u) { return String(u).replace(/[\\/]+$/, "").toLowerCase(); }));
        Array.from(owners.keys()).forEach(function (dir) {
            for (var d = dir.toLowerCase(); ;) {   // the folder, then each folder above it
                if (keys.has(d)) { owners.delete(dir); return; }
                var up = d.lastIndexOf("\\");
                if (up < 0) return;
                d = d.slice(0, up);
            }
        });
    }

    return { of: of, forget: forget };
})();
