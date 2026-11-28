/* live-update, host: what is on disk now, and what this extension host
   started with.

   extension.js is host code only: the patches' panel scripts are in
   webview/cc-panel.html (lib/PanelScripts.ps1), which every panel reads from
   disk when it is built, beside webview/index.js. So a change to extension.js
   is new host code, and a change under webview/ is new panel code.

   `loaded` is read while extension.js itself is being evaluated, so it is the
   code this host runs. Later reads are cached by size and write time: the file
   is 3 MB. */
globalThis.__ccLiveDisk = globalThis.__ccLiveDisk || (function () {
    var fs = require("fs"), path = require("path"), crypto = require("crypto");
    var dir = __dirname;
    var js = path.join(dir, "extension.js");
    var web = ["index.js", "index.css"].map(function (f) { return path.join(dir, "webview", f); });
    var panel = path.join(dir, "webview", "cc-panel.html");
    var cache = { key: null, host: null };

    function stamp(file) {
        try { var s = fs.statSync(file); return s.size + ":" + s.mtimeMs; } catch (e) { return "none"; }
    }

    /* A hash of extension.js, or null when it cannot be read. A rewrite with the
       same bytes (a run that changed only panel code) hashes the same. */
    function host() {
        var key = stamp(js);
        if (key === cache.key) return cache.host;
        var h = null;
        try { h = crypto.createHash("sha1").update(fs.readFileSync(js)).digest("hex"); } catch (e) {}
        cache = { key: key, host: h };
        return h;
    }

    /* The webview bundle and stylesheet, and the patches' panel scripts: what a
       panel loads from disk when it is built. */
    function webStamp() { return web.map(stamp).join("|"); }
    function panelStamp() { return stamp(panel); }

    return { dir: dir, loaded: host(), host: host, webStamp: webStamp, panelStamp: panelStamp };
})();
