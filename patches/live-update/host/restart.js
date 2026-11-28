/* live-update, host: host code that changed, loaded by restarting the
   extension host once no Claude in this window is working.

   A restart ends every claude.exe this window runs, so it waits until every
   channel of every panel may end: at rest (a turn, a queued message and a
   running background task all hold upstream's `atRest` false), no sign-in
   running on it, and no Remote Control still connecting. And with no process
   still starting (upstream's `processStarted`) and no debug session running
   (a debugger may live in this host). Then it waits QUIET_MS more, and looks
   again. What it waits for is logged each time that changes.

   A connected Remote Control does not hold it, unlike upstream's own check
   before it restarts a process (`mayRestartNow`): `remoteControlAtStartup`
   keeps it connected in every chat for as long as the chat is open, and with
   that the restart never came (measured 2026-11-28). remote.js turns it back
   on after the restart, on the same phone session.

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
    var wanted = null, quiet = null, look = null, going = false, declined = false, said = null;

    function holds(c, ch) {
        var where = ch.sessionId ? " in " + ch.sessionId : "";
        if (ch.atRest === false) return "a Claude is working" + where;
        if (c.activeOAuthQuery && ch.query === c.activeOAuthQuery) return "a sign-in is running" + where;
        if (ch.remoteControlState && ch.remoteControlState.status === "connecting") return "Remote Control is connecting" + where;
        return null;
    }

    /* What the restart waits for, or null. */
    function waitingFor() {
        var why = null;
        globalThis.__ccLiveViews.eachComms(function (c) {
            if (c.pendingChannels) c.pendingChannels.forEach(function (p) { if (!why && p && p.processStarted) why = "a Claude is starting"; });
            if (c.channels) c.channels.forEach(function (ch) { if (!why && ch) why = holds(c, ch); });
        });
        return why || (vscode.debug.activeDebugSession ? "a debug session is running" : null);
    }

    function say(why) {
        if (why === said) return;
        said = why;
        log("the restart waits: " + why);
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
        said = null;
        log("restarting the extension host: " + why);
        globalThis.__ccLiveRemote.keep();
        Promise.all(globalThis.__ccLiveViews.stashAll()).then(function () { setTimeout(restart, STASH_MS); });
    }

    function check() {
        look = null;
        if (!wanted || going || declined) return;
        var why = waitingFor();
        if (why) { clearTimeout(quiet); quiet = null; say(why); return; }
        if (quiet) return;
        quiet = setTimeout(function () {
            quiet = null;
            if (wanted && !waitingFor()) go(wanted);
        }, QUIET_MS);
    }

    /* Something happened; it is looked at once it settles. */
    function poke() {
        if (wanted && !look && !going && !declined) look = setTimeout(check, LOOK_MS);
    }

    function offer() {
        var now = "Restart now";
        Promise.resolve(vscode.window.showInformationMessage(
            "Claude Code patches changed host code. The extension host restarts by itself once no Claude in this window is working; Remote Control comes back after it.", now
        )).then(function (pick) { if (pick === now && wanted) go(wanted + ", asked from the notification"); }, function () {});
    }

    function schedule(why) {
        if (wanted) return;
        wanted = why;
        log("a restart is wanted: " + why);
        offer();
        check();
    }

    try { vscode.debug.onDidTerminateDebugSession(poke); } catch (e) {}

    return { schedule: schedule, poke: poke };
})();
