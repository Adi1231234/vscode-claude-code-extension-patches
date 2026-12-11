/* The recorder's own folder, in the user's profile: status.json says whether it
   is up, and the windows it was off while chats ran. The same as adi-tools'
   packages/created-files/status.mjs; change the two together. */
globalThis.__ccCFStatus = globalThis.__ccCFStatus || (function () {
    var fs = require("fs");
    var path = require("path");
    var os = require("os");

    var DIR = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
        "claude-code-patches", "created-files");

    function read() {
        try { return JSON.parse(fs.readFileSync(path.join(DIR, "status.json"), "utf8")); }
        catch (e) { return null; }
    }

    /* Refused for an elevated process, and being refused means it exists. */
    function alive(pid) {
        if (!pid) return false;
        try { process.kill(pid, 0); return true; }
        catch (e) { return e.code === "EPERM"; }
    }

    /* A crash or a reboot leaves running:true behind, and after a reboot its process
       id may belong to another program. */
    function recording() {
        var s = read();
        if (!s || !s.running) return false;
        if (Date.parse(s.startedAt) < Date.now() - os.uptime() * 1000 - 5000) return false;
        return alive(s.pid);
    }

    /* The windows the recorder was off (ms from, to) that fall in a chat's time: what
       it made then has no maker on record, so its list may be short. */
    function gapsFor(from, to) {
        var s = read(), gaps = s && s.gaps;
        if (!Array.isArray(gaps)) return [];
        return gaps.filter(function (g) { return Date.parse(g.to) > from && Date.parse(g.from) < to; });
    }

    return { DIR: DIR, recording: recording, gapsFor: gapsFor };
})();
