/* live-update, host: something of the extension changed on disk - what has to
   happen for this window to run it.

     host code in extension.js      a restart, once no Claude works (restart.js)
     a host module (cc-host/*.js)   swapped in place (lib/js/ccHostModules.js),
                                    then the panels reload, since what they
                                    subscribed to went with the old copy
     panel scripts, webview bundle  the panels reload, each keeping its Claude

   New host code also waits for the restart before the open panels reload: the
   new panel code may lean on it. A panel built meanwhile gets the panel code
   on disk all the same, the scripts with the bundle they were written with
   (lib/js/ccPanelFile.js): holding the scripts back alone once handed a panel
   old scripts beside a new index.js, and it stopped rendering. */
globalThis.__ccLiveDecide = globalThis.__ccLiveDecide || (function () {
    var D = globalThis.__ccLiveDisk, log = globalThis.__ccLiveLog;
    var seen = { panel: D.panelStamp(), web: D.webStamp() };

    function swapModules() {
        var M = globalThis.__ccHostModules, out = { swapped: [], failed: [] };
        if (!M) return out;
        M.changed().forEach(function (name) {
            try { if (M.reload(name) === "swapped") out.swapped.push(name); }
            catch (e) { out.failed.push(name); log("host module " + name + " was not swapped: " + (e && e.message)); }
        });
        return out;
    }

    return function decide() {
        var now = D.host(), was = D.loaded;
        var R = globalThis.__ccLiveRestart, V = globalThis.__ccLiveViews;
        if (!now || !was) return R.schedule("extension.js changed in a way this host cannot read");
        if (now !== was) return R.schedule("host code in extension.js changed");
        var mods = swapModules();
        if (mods.failed.length) return R.schedule("host module " + mods.failed.join(", ") + " did not load");
        var panel = D.panelStamp(), web = D.webStamp(), why = [];
        if (panel !== seen.panel) why.push("the panel scripts");
        if (web !== seen.web) why.push("the webview bundle");
        if (mods.swapped.length) why.push("host module " + mods.swapped.join(", "));
        seen = { panel: panel, web: web };
        if (why.length) V.reloadAll(why.join(", ") + " changed");
        else log("a file changed, but nothing this window runs");
    };
})();
