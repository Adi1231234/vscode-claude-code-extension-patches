/* Drops the created files that belong to a repository: what git tracks is real
   work and "Delete all" must never reach it, and a bare repository's files are its
   database. The same rule as adi-tools/packages/created-files/tracked.mjs, which
   the bundle cannot import. What git tracks is kept per repository until its index
   changes; when git cannot answer, nothing from that repository is offered. */
globalThis.__ccCFTracked = globalThis.__ccCFTracked || (function () {
    var fsp = globalThis.__ccCFFs.promises;   // the folders walked are any a chat wrote in, a *.asar one included
    var statOf = globalThis.__ccCFStatOf;
    var path = require("path");
    var Owners = globalThis.__ccCFOwners;
    var MAX_LISTINGS = 16;
    var listings = new Map();
    var moved = 0;

    /* Windows ignores case in a path and git does not. */
    function norm(p) { return p.replace(/\\/g, "/").toLowerCase(); }

    async function indexStamp(root) {
        var gitDir = path.join(root, ".git");
        if ((await fsp.stat(gitDir)).isFile()) {
            gitDir = path.resolve(root, /^gitdir:\s*(.+)$/m.exec(await fsp.readFile(gitDir, "utf8"))[1].trim());
        }
        var index = await statOf(path.join(gitDir, "index"));
        return index ? index.size + ":" + index.mtimeMs : "empty";
    }

    function lsFiles(root) { return globalThis.__ccCFGit.run(["-C", root, "ls-files", "-z"]); }

    var breathe = globalThis.__ccCFBreathe;

    /* git names a file by its path below the root with "/" between parts and no "."
       or ".." in it, so the root's own form plus the lower-cased name is the same key
       norm(path.join(root, rel)) gives. A repository cloned into a chat's scratchpad
       holds 100,000 files and more: built in one go, the keys held the thread for
       400 ms (measured 2026-11-20), so other work runs between slices of them
       (2,000 take about 16 ms). */
    var KEYS_PER_SLICE = 2000;
    async function keysOf(root, rels) {
        var prefix = norm(path.join(root, "x")).slice(0, -1), paths = new Set();
        for (var i = 0; i < rels.length; i++) {
            if (rels[i]) paths.add(prefix + rels[i].toLowerCase());
            if (i % KEYS_PER_SLICE === KEYS_PER_SLICE - 1) await breathe();
        }
        return paths;
    }

    async function trackedIn(root) {
        try {
            var stamp = await indexStamp(root);
            var known = listings.get(root);
            if (known && known.stamp === stamp) return known.paths;
            if (known) moved++;
            var paths = await keysOf(root, (await lsFiles(root)).split("\0"));
            if (listings.size >= MAX_LISTINGS) listings.clear();
            listings.set(root, { stamp: stamp, paths: paths });
            return paths;
        } catch (e) { return null; }
    }

    /* The paths outside any repository, and those git does not track. */
    async function drop(paths) {
        var byRepo = new Map(), kept = [], byDir = await Owners.of(paths);
        paths.forEach(function (p) {
            var owner = byDir.get(path.dirname(p));
            if (!owner) { kept.push(p); return; }
            if (owner.kind !== "repository") return;
            if (!byRepo.has(owner.root)) byRepo.set(owner.root, []);
            byRepo.get(owner.root).push(p);
        });
        for (var entry of byRepo) {
            var tracked = await trackedIn(entry[0]);
            if (tracked) entry[1].forEach(function (p) { if (!tracked.has(norm(p))) kept.push(p); });
        }
        return kept;
    }

    /* Every folder that holds a tracked file, at any depth, or null when git cannot answer. */
    async function trackedFolders(root) {
        var paths = await trackedIn(root);
        if (!paths) return null;
        var known = listings.get(root);
        if (known.folders) return known.folders;
        var folders = new Set(), n = 0;
        for (var p of paths) {
            for (var i = p.lastIndexOf("/"); i > 0 && !folders.has(p.slice(0, i)); i = p.lastIndexOf("/", i - 1)) folders.add(p.slice(0, i));
            if (++n % KEYS_PER_SLICE === 0) await breathe();
        }
        known.folders = folders;
        return folders;
    }

    /* The folders a chat made that hold nothing git tracks, and those that are a
       repository of their own (a clone, a worktree: shown whole). A folder git tracks
       files under is real work. When git cannot answer, the folder is not offered. */
    async function keepFolders(dirs) {
        var kept = [];
        for (var dir of dirs) {
            var owner = await Owners.at(dir);
            if (!owner || owner.root === dir) kept.push(dir);
            else if (owner.kind === "repository") {
                var under = await trackedFolders(owner.root);
                if (under && !under.has(norm(dir))) kept.push(dir);
            }
        }
        return kept;
    }

    /* Moves whenever what git tracks may have changed: a repository's index changed
       since it was read (a commit, an add). A caller that keeps filtered paths
       filters them all again when it moves, and otherwise only its new ones. */
    async function version() {
        await Promise.all(Array.from(listings).map(async function (kv) {
            if ((await indexStamp(kv[0]).catch(function () { return null; })) === kv[1].stamp) return;
            listings.delete(kv[0]);
            moved++;
        }));
        return moved;
    }

    /* Look again at which folders are repositories under these folders (the
       recorder's `repo` lines: the chat's git made one in each). A `git init` and a
       commit over files already listed change no index this filter knew of, so the
       version moves: what is listed is filtered again. One move for all of them:
       each moved version filters every listed file again. */
    function forget(unders) {
        if (!unders.length) return;
        Owners.forget(unders);
        moved++;
    }

    return { drop: drop, keepFolders: keepFolders, version: version, forget: forget };
})();
