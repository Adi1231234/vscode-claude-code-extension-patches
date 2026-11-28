/* Host runtime: host code of ours that can be replaced while the editor runs.

   Everything else a patch adds to the host is prepended to extension.js, and a
   window's extension host loads extension.js once, when it starts - so a change
   there waits for that host to restart, and a restart stops every Claude the
   window runs. A part loaded through here lives in a file of its own,
   <ext>/cc-host/<name>.js, which apply.ps1 writes with the bundles
   (lib/HostModule.ps1). It runs here at the moment its prepended text would
   have run, and patches/live-update runs it again, in place, when the file
   changes: what the old copy left on globalThis is let go first, and each value
   there that has a dispose() is asked to close what it holds open (a folder
   watch, a timer, a worker thread).

   Only a part that nothing holds on to past a call can be loaded this way:
   upstream code reaches it through globalThis at each use (created-files' hook
   is `globalThis.__ccCF.handle(...)`), so the next call finds the new copy. */
globalThis.__ccHostModules = globalThis.__ccHostModules || (function () {
    var fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
    var mods = new Map();   // name -> { file, req, hash, keys, broken }

    function hash(text) { return crypto.createHash("sha1").update(text).digest("hex"); }

    /* A syntax error throws here, before anything of the old copy is let go. */
    function compile(file, text) {
        return vm.compileFunction(text, ["require"], { filename: file });
    }

    /* Runs a compiled part; the globals it added are the ones it owns. */
    function run(fn, req) {
        var before = new Set(Object.keys(globalThis));
        fn(req);
        return Object.keys(globalThis).filter(function (k) { return !before.has(k); });
    }

    function release(m) {
        m.keys.forEach(function (k) {
            var v = globalThis[k];
            if (v && typeof v.dispose === "function") { try { v.dispose(); } catch (e) {} }
        });
        m.keys.forEach(function (k) { delete globalThis[k]; });
        m.keys = [];
    }

    /* At host start, from the stub in extension.js. A part that cannot load is
       left out, never the reason extension.js fails to load. */
    function load(name, req, dir) {
        var file = path.join(dir, "cc-host", name + ".js");
        var m = { file: file, req: req, hash: null, keys: [], broken: false };
        mods.set(name, m);
        try {
            var text = fs.readFileSync(file, "utf8");
            m.hash = hash(text);
            m.keys = run(compile(file, text), req);
        } catch (e) {
            m.broken = true;
            console.error("[claude-code-patches] host module " + name + " did not load: " + (e && e.stack || e));
        }
    }

    /* The part again, from its file: "same" when the file did not change,
       "swapped" when the new copy runs now. Throws when it cannot: a part that
       fails half way is broken and only a host restart brings it back. */
    function reload(name) {
        var m = mods.get(name);
        if (!m) throw new Error("no host module " + name);
        var text = fs.readFileSync(m.file, "utf8"), h = hash(text);
        if (h === m.hash && !m.broken) return "same";
        var fn = compile(m.file, text);
        release(m);
        m.hash = h;
        m.broken = true;
        m.keys = run(fn, m.req);
        m.broken = false;
        return "swapped";
    }

    /* The loaded parts whose file is not what they run. */
    function changed() {
        var out = [];
        mods.forEach(function (m, name) {
            var text = null;
            try { text = fs.readFileSync(m.file, "utf8"); } catch (e) {}
            if (text !== null && (m.broken || hash(text) !== m.hash)) out.push(name);
        });
        return out;
    }

    return { load: load, reload: reload, changed: changed };
})();
