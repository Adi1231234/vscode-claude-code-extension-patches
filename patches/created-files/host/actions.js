/* What the dialog's buttons do, asked of the extension host's thread (host/main/editor.js),
   the only one that can reach the editor's APIs. The caller passes only paths it
   has just read from the chat's list.

   A copy goes as one text and a delete a part at a time: Delete all of a chat with
   a million files would otherwise hand the extension host's thread one list of a million
   paths to take in at once. */
globalThis.__ccCFActions = globalThis.__ccCFActions || (function () {
    var PER_ASK = 1000;
    function ask(fn, arg) { return globalThis.__ccCFPort.ask(fn, arg); }

    function reveal(p) { ask("reveal", p).catch(function () {}); }

    function copy(paths) { return ask("copy", paths.join("\n")); }

    /* Resolves to how many are still there. */
    async function trash(paths) {
        var failed = 0;
        for (var i = 0; i < paths.length; i += PER_ASK) failed += await ask("trash", paths.slice(i, i + PER_ASK));
        return failed;
    }

    return { reveal: reveal, copy: copy, trash: trash };
})();
