/* Where a chat's scratchpad is, as its transcript says. Claude Code kept it at
   %TEMP%\claude\<project>\<session id>\scratchpad, a path that names the chat
   (scratch.js finds those by walking). Since December 2026 (the oldest here is from
   2026-12-03) it is %TEMP%\claude\s\<number>\scratchpad, one per CLI process:
   nothing in that path names the chat, and a process that runs several chats in
   turn keeps one folder for all of them. Every environment record of the
   transcript names it (`scratchpadDirectory`). Measured 2026-12-08: 263 such
   folders, and the 17 that held files (44,137 of them) were each named by a
   transcript. Adi Tools carries the same (packages/created-files/pads.mjs). */
globalThis.__ccCFPads = globalThis.__ccCFPads || (function () {
    var path = require("path");
    var os = require("os");
    var KEY = '"scratchpadDirectory"';
    var claudeTemp = path.join(os.tmpdir(), "claude").toLowerCase() + "\\";

    /* The scratchpad an environment record names, or null. Only a folder named
       scratchpad in the CLI's temp folder: its files are offered for deletion. */
    function padOf(text) {
        if (text.indexOf(KEY) < 0) return null;
        var o;
        try { o = JSON.parse(text); } catch (e) { return null; }
        var dir = o && o.attachment && o.attachment.snapshot && o.attachment.snapshot.scratchpadDirectory;
        if (typeof dir !== "string") return null;
        var p = path.normalize(dir).replace(/\\+$/, ""), folded = p.toLowerCase();
        return folded.indexOf(claudeTemp) === 0 && /\\scratchpad$/.test(folded) ? p : null;
    }

    return { NEEDLE: Buffer.from(KEY), padOf: padOf };
})();
