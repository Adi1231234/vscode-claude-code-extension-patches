/* live-update, host: the panel scripts a panel gets when it is built.

   getHtmlForWebview asks this first (edits/template.js) and uses its own copy,
   the one this host loaded, whenever the answer is undefined. The answer is the
   copy on disk only when the host code around it is still the code this host
   runs: a panel script may lean on host code of the same run, and new host code
   waits for a restart (restart.js).

   The run is evaluated the way the template evaluates it, as a template
   literal whose one interpolation is the nonce - the patch writes it only when
   that holds (patch.ps1). */
globalThis.__ccLivePanel = globalThis.__ccLivePanel || (function () {
    var D = globalThis.__ccLiveDisk, log = globalThis.__ccLiveLog;
    var TICK = String.fromCharCode(96);
    var built = { panel: null, fn: null };

    function compile(parts) {
        if (built.panel !== parts.panel) {
            built = { panel: parts.panel, fn: new Function(parts.nonce, "return " + TICK + parts.region + TICK) };
        }
        return built.fn;
    }

    return function panel(nonce) {
        var now = D.current(), was = D.loaded;
        if (!now || !was || now.host !== was.host || now.panel === was.panel) return undefined;
        try {
            return compile(now).call(null, nonce);
        } catch (e) {
            log("the panel scripts on disk did not evaluate, so this panel gets the ones loaded: " + (e && e.message));
            return undefined;
        }
    };
})();
