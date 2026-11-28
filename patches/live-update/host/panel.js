/* live-update, host: the panel scripts a panel gets when it is built.

   getHtmlForWebview asks this first (edits/template.js) and uses its own copy,
   the one this host loaded, whenever the answer is undefined. The answer is the
   copy on disk only when the host code around it is still the code this host
   runs: a panel script may lean on host code of the same run, and new host code
   waits for a restart (restart.js). */
globalThis.__ccLivePanel = globalThis.__ccLivePanel || (function () {
    var D = globalThis.__ccLiveDisk, P = globalThis.__ccLiveParts, log = globalThis.__ccLiveLog;
    var built = { panel: null, fn: null };   // the run on disk, compiled once

    return function panel(nonce) {
        var now = D.current(), was = D.loaded;
        if (!now || !was || now.host !== was.host || now.panel === was.panel) return undefined;
        try {
            if (built.panel !== now.panel) built = { panel: now.panel, fn: P.compile(now) };
            return built.fn(nonce);
        } catch (e) {
            log("the panel scripts on disk did not evaluate, so this panel gets the ones loaded: " + (e && e.message));
            return undefined;
        }
    };
})();
