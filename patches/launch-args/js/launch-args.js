/* launch-args: extra CLI flags for the chats the user names, the panel's
   answer to what `claude --disallowedTools ...` does in a terminal.

   Read at every spawn from <Claude config dir>/ide-launch-args.json, a list
   of rules:
     [{ "sessions": ["<session id>", ...] or "<file of ids, one per line>",
        "args": { "<flag without -->": "<value>" or null } }]
   A rule whose sessions hold the id the chat resumes adds its args to the
   spawn's extraArgs (same form: null is a bare flag). A relative sessions
   file is read from the config dir; `#` starts a comment line there.
   No file, no id, no match or a file that does not parse: nothing is added,
   and the spawn is the app's own, argument for argument. */
globalThis.__ccLaunchArgs = globalThis.__ccLaunchArgs || (function () {
    var fs = require("fs");
    var path = require("path");
    var home = process.env.CLAUDE_CONFIG_DIR || path.join(require("os").homedir(), ".claude");
    var file = path.join(home, "ide-launch-args.json");

    function read(p) {
        try { return fs.readFileSync(p, "utf8"); } catch (e) { return null; }
    }

    function ids(sessions) {
        if (Array.isArray(sessions)) return sessions;
        var text = typeof sessions === "string" ? read(path.resolve(home, sessions)) : null;
        if (text === null) return [];
        return text.split(/\r?\n/).map(function (s) { return s.trim(); })
            .filter(function (s) { return s && s.charAt(0) !== "#"; });
    }

    function rules() {
        var text = read(file);
        if (text === null) return [];
        try {
            var list = JSON.parse(text);
            return Array.isArray(list) ? list : [];
        } catch (e) {
            console.warn("[launch-args] " + file + " is not valid JSON, no flags added: " + e.message);
            return [];
        }
    }

    return {
        args: function (sessionId) {
            var out = {};
            if (!sessionId) return out;
            rules().forEach(function (r) {
                if (r && r.args && ids(r.sessions).indexOf(sessionId) >= 0) Object.assign(out, r.args);
            });
            return out;
        }
    };
})();
