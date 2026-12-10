/* Where the starred sessions are kept: one small file outside the extension,
   so an extension update does not take it, and outside any one editor
   profile or build, so every window of every build sees the same stars.
   %LOCALAPPDATA%\claude-code-patches is where the toast shortcuts already go
   (patches/panel-settings). The file is {"ids": [<session id>, ...]}. */
globalThis.__ccStarFile = (function () {
    var fs = require("fs"), path = require("path"), os = require("os");
    var base = process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share");
    var dir = path.join(base, "claude-code-patches");
    var name = "starred-sessions.json";
    var file = path.join(dir, name);

    /* A missing or unreadable file is no stars, never an error. */
    function read() {
        try {
            var data = JSON.parse(fs.readFileSync(file, "utf8"));
            return Array.isArray(data.ids) ? data.ids.filter(function (id) { return typeof id === "string"; }) : [];
        } catch (e) {
            return [];
        }
    }

    /* Written whole or not at all: to a file of its own, then renamed over. */
    function write(ids) {
        fs.mkdirSync(dir, { recursive: true });
        var tmp = file + "." + process.pid + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify({ ids: ids }, null, 1));
        fs.renameSync(tmp, file);
    }

    /* One change, applied to what the file holds now: another window may
       have written since this one last read it. */
    function change(id, on) {
        var ids = read();
        var i = ids.indexOf(id);
        if (on && i < 0) ids.push(id);
        if (!on && i >= 0) ids.splice(i, 1);
        write(ids);
        return ids;
    }

    return { dir: dir, name: name, read: read, change: change };
})();
