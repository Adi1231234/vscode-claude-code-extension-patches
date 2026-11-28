/* live-update, host: Remote Control across a restart of the extension host.

   A restart ends every claude.exe, and the Remote Control bridge a phone is on
   with it. The chat a panel starts again is resumed, and asked to turn Remote
   Control on it reattaches to the bridge session the phone already has
   (measured 2026-11-28: "Reattaching to persisted bridge session ... at seq
   1183", connected about 4 s after the launch). Upstream asks that by itself
   only with `remoteControlAtStartup`; a chat it was turned on in by hand would
   come back without it.

   So before the restart each chat with Remote Control on is marked, one empty
   file per session, since several windows may restart at once. When that
   session runs again, in any window, and its launch has decided about Remote
   Control, it is turned on with upstream's own toggle, the one the panel's
   button calls. A launch that turned it on itself is left alone. A mark is
   read once; one nobody read within a day is dropped. */
globalThis.__ccLiveRemote = globalThis.__ccLiveRemote || (function () {
    var fs = require("fs"), path = require("path"), os = require("os"), log = globalThis.__ccLiveLog;
    var DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
        "claude-code-patches", "live-update", "remote-control");
    var DAY_MS = 86400000, SESSION = /^[0-9a-f-]+$/i;
    var wanted = read(), armed = new WeakSet();

    function read() {
        var out = new Set();
        try {
            fs.readdirSync(DIR).forEach(function (sid) {
                var file = path.join(DIR, sid);
                try {
                    if (SESSION.test(sid) && Date.now() - fs.statSync(file).mtimeMs < DAY_MS) out.add(sid);
                    else fs.unlinkSync(file);
                } catch (e) {}
            });
        } catch (e) {}
        return out;
    }

    function forget(sid) {
        wanted.delete(sid);
        try { fs.unlinkSync(path.join(DIR, sid)); } catch (e) {}
    }

    function status(ch) { return ch.remoteControlState && ch.remoteControlState.status; }

    /* Before the restart: this window's chats with Remote Control on. */
    function keep() {
        var n = 0;
        globalThis.__ccLiveViews.eachComms(function (c) {
            if (c.channels) c.channels.forEach(function (ch) {
                if (!ch || status(ch) !== "connected" || !SESSION.test(ch.sessionId || "")) return;
                try {
                    fs.mkdirSync(DIR, { recursive: true });
                    fs.writeFileSync(path.join(DIR, ch.sessionId), "");
                    n++;
                } catch (e) { log("Remote Control of " + ch.sessionId + " was not noted: " + e.message); }
            });
        });
        if (n) log("Remote Control is on in " + n + " chat(s); it is turned back on after the restart");
    }

    function turnOn(comms, id, ch, sid) {
        if (comms.channels.get(id) !== ch || !wanted.has(sid)) return;
        if (ch.remoteControlStartup === "seeded") { armed.delete(ch); return; }
        forget(sid);
        var now = status(ch);
        if (now !== "disconnected") { log("Remote Control of " + sid + " is " + now + " after the restart, by itself"); return; }
        log("turning Remote Control back on for " + sid + ", as it was before the restart");
        Promise.resolve(comms.toggleRemoteControl(id, true)).catch(function (e) {
            log("Remote Control of " + sid + " did not come back: " + (e && e.message));
        });
    }

    /* Every frame a panel is sent (api.js). The first one for a marked chat,
       which upstream sends as soon as the launch has it, waits for the chat's
       init answer: upstream decides about Remote Control on that answer, and
       took it first. A launch still deciding ("seeded") is looked at again on
       the next frame, which its decision sends. */
    function seen(comms, frame) {
        if (!wanted.size || !frame || !frame.channelId || !comms || !comms.channels) return;
        var id = frame.channelId, ch = comms.channels.get(id);
        if (!ch || armed.has(ch) || !wanted.has(ch.sessionId)) return;
        armed.add(ch);
        var sid = ch.sessionId, q = ch.query;
        Promise.resolve(q && typeof q.initializationResult === "function" ? q.initializationResult() : null)
            .then(function () { turnOn(comms, id, ch, sid); }, function () {});
    }

    return { keep: keep, seen: seen };
})();
