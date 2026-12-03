/* patch-report: say so in the editor when patches did not apply.

   apply.ps1 writes cc-patch-report.json beside extension.js on every run
   ({ version, missed: [patch names] }). A [miss] used to be a line in a console
   nobody watched - install.ps1 runs after an update, in the background - so
   2.1.334 ran for days with 20 patches gone and nothing on screen said so. When
   the list is not empty, the editor's own warning names them, once per window,
   until "Don't show again" for that exact list. */
(function () {
    var fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");

    function read() {
        try {
            return JSON.parse(fs.readFileSync(path.join(__dirname, "cc-patch-report.json"), "utf8"));
        } catch (e) {
            return null;
        }
    }

    /* One file per version and list, outside the extension so an update does
       not take it: a different list is a new problem and is shown again. */
    function seenFile(r) {
        var id = crypto.createHash("sha1").update(r.version + ":" + r.missed.join(",")).digest("hex").slice(0, 12);
        var base = process.env.LOCALAPPDATA || path.join(os.homedir(), ".cache");
        return path.join(base, "claude-code-patches", "report-seen", id);
    }

    function text(r) {
        var n = r.missed.length;
        return "Claude Code patches: " + n + (n === 1 ? " patch" : " patches") +
            " did not apply to " + r.version + " (" + r.missed.join(", ") + "). " +
            "Run install.ps1 again once the patches are updated for this version.";
    }

    function show() {
        var r = read();
        if (!r || !Array.isArray(r.missed) || !r.missed.length) return;
        var seen = seenFile(r);
        if (fs.existsSync(seen)) return;
        var vscode = require("vscode"), hide = "Don't show again";
        vscode.window.showWarningMessage(text(r), hide).then(function (pick) {
            if (pick !== hide) return;
            try {
                fs.mkdirSync(path.dirname(seen), { recursive: true });
                fs.writeFileSync(seen, "");
            } catch (e) { /* shown again next time - no harm */ }
        });
    }

    try { show(); } catch (e) { /* never in the way of the extension starting */ }
})();
