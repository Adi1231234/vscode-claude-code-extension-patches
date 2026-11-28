/* live-update, host: host code that changed, loaded by restarting the
   extension host once no Claude in this window is working.

   A restart ends every claude.exe this window runs, so it waits until every
   channel of every panel may end - upstream's own `mayRestartNow`, the check
   it makes before it restarts a process itself: at rest (a turn, a queued
   message and a running background task all hold `atRest` false), no sign-in
   running on it, and no Remote Control connected or connecting, which a
   restart would cut off. And with no process still starting (upstream's
   `processStarted`) and no debug session running (a debugger may live in
   this host). Then it waits QUIET_MS more, and looks again.

   Nothing polls. Every frame a panel is sent passes api.js, which pokes
   this, and so does a debug session's end: a turn ending is a frame. The
   notification offers to do it right away; drafts are kept either way
   (panel/draft.js).

   The restart command never answers the host it stops: the editor drops that
   host's open calls, and ours ends as "Canceled" - the restart happening. An
   answer means this host still runs, because something in the window turned
   the restart down; trying again on its own would only be turned down again,
   so from then on only the notification's button asks. */
globalThis.__ccLiveRestart = globalThis.__ccLiveRestart || (function () {
    var vscode = require("vscode"), log = globalThis.__ccLiveLog;
    var QUIET_MS = 10000, LOOK_MS = 200, STASH_MS = 300;
    var wanted = null, quiet = null, look = null, going = false, declined = false;

    function mayEnd(c, ch) {
        if (!ch) return true;
        return typeof c.mayRestartNow === "function" ? !!c.mayRestartNow(ch) : ch.atRest !== false;
    }

    function working() {
        var busy = false;
        globalThis.__ccLiveViews.eachComms(function (c) {
            if (c.pendingChannels) c.pendingChannels.forEach(function (p) { if (p && p.processStarted) busy = true; });
            if (c.channels) c.channels.forEach(function (ch) { if (!mayEnd(c, ch)) busy = true; });
        });
        return busy || !!vscode.debug.activeDebugSession;
    }

    function stopped(e) { return !!e && (e.name === "Canceled" || e.message === "Canceled"); }

    function restart() {
        Promise.resolve(vscode.commands.executeCommand("workbench.action.restartExtensionHost")).then(function () {
            going = false;
            declined = true;
            log("the restart did not happen: something in this window turned it down; the notification can still ask");
            offer();
        }, function (e) {
            if (stopped(e)) return;
            going = false;
            log("the restart failed: " + (e && e.message));
        });
    }

    /* Every panel keeps its draft first; the restart rebuilds them all. */
    function go(why) {
        if (going) return;
        going = true;
        clearTimeout(quiet);
        clearTimeout(look);
        quiet = look = null;
        log("restarting the extension host: " + why);
        Promise.all(globalThis.__ccLiveViews.stashAll()).then(function () { setTimeout(restart, STASH_MS); });
    }

    function check() {
        look = null;
        if (!wanted || going || declined) return;
        if (working()) { clearTimeout(quiet); quiet = null; return; }
        if (quiet) return;
        quiet = setTimeout(function () {
            quiet = null;
            if (wanted && !working()) go(wanted);
        }, QUIET_MS);
    }

    /* Something happened; it is looked at once it settles. */
    function poke() {
        if (wanted && !look && !going && !declined) look = setTimeout(check, LOOK_MS);
    }

    function offer() {
        var now = "Restart now";
        Promise.resolve(vscode.window.showInformationMessage(
            "Claude Code patches changed host code. The extension host restarts by itself once no Claude in this window is working.", now
        )).then(function (pick) { if (pick === now && wanted) go(wanted + ", asked from the notification"); }, function () {});
    }

    function schedule(why) {
        if (wanted) return;
        wanted = why;
        log("a restart waits until no Claude in this window is working: " + why);
        offer();
        check();
    }

    try { vscode.debug.onDidTerminateDebugSession(poke); } catch (e) {}

    return { schedule: schedule, poke: poke };
})();
