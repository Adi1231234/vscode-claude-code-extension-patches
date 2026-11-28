/* live-update, host: what is on disk now, and what this extension host
   started with.

   `loaded` is read while extension.js itself is being evaluated, so it is the
   code this host runs. Later reads are cached by size and write time: a panel
   build asks every time, and the file is 3 MB. */
globalThis.__ccLiveDisk = globalThis.__ccLiveDisk || (function () {
    var fs = require("fs"), path = require("path");
    var P = globalThis.__ccLiveParts;
    var dir = __dirname;
    var js = path.join(dir, "extension.js");
    var web = [path.join(dir, "webview", "index.js"), path.join(dir, "webview", "index.css")];
    var cache = { key: null, parts: null };

    function stamp(file) {
        try { var s = fs.statSync(file); return s.size + ":" + s.mtimeMs; } catch (e) { return "none"; }
    }

    /* extension.js in parts (parts.js), or null when it cannot be read or split. */
    function current() {
        var key = stamp(js);
        if (key === cache.key) return cache.parts;
        var parts = null;
        try { parts = P.split(fs.readFileSync(js, "utf8")); } catch (e) {}
        cache = { key: key, parts: parts };
        return parts;
    }

    /* The webview bundle and stylesheet a panel loads from disk when it opens. */
    function webStamp() { return web.map(stamp).join("|"); }

    return { dir: dir, loaded: current(), current: current, webStamp: webStamp };
})();
