/* live-update, host: where it says what it decided. Updating by itself is
   silent by design, so every decision gets a line - why a panel reloaded, why a
   restart waits - in the editor's Output view, "Claude Code Patches". */
globalThis.__ccLiveLog = globalThis.__ccLiveLog || (function () {
    var channel = null;

    function open() {
        if (channel) return channel;
        try { channel = require("vscode").window.createOutputChannel("Claude Code Patches", { log: true }); }
        catch (e) { channel = { info: function () {} }; }
        return channel;
    }

    return function log(text) {
        try { open().info("[live-update] " + text); } catch (e) {}
    };
})();
