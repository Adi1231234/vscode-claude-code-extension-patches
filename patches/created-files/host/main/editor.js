/* What the dialog's buttons do, through the editor's own APIs (revealFileInOS,
   the clipboard, a trash delete), so nothing is shelled out and neither editor is
   branched on. Asked by the created-files thread (host/actions.js), which passes
   only paths it has just read from the chat's list. */
globalThis.__ccCFEditor = globalThis.__ccCFEditor || (function () {
    var fs = require("fs");

    function vscode() { try { return require("vscode"); } catch (e) { return null; } }

    function reveal(p) {
        var v = vscode();
        if (v) return Promise.resolve(v.commands.executeCommand("revealFileInOS", v.Uri.file(p)));
        return Promise.resolve();
    }

    function copy(text) {
        var v = vscode();
        return v ? Promise.resolve(v.env.clipboard.writeText(text)) : Promise.resolve();
    }

    /* One at a time, and resolves to how many are still there: a file that went
       meanwhile (a double click, the chat itself) is not a failure. */
    async function trash(paths) {
        var v = vscode(), failed = 0;
        if (!v) return paths.length;
        for (var p of paths) {
            try { await v.workspace.fs.delete(v.Uri.file(p), { useTrash: true, recursive: true }); }   // a folder the chat made whole goes whole
            catch (e) { if (fs.existsSync(p)) failed++; }
        }
        return failed;
    }

    return { reveal: reveal, copy: copy, trash: trash };
})();
