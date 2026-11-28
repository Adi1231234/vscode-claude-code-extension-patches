/* live-update, host: one panel reloads, and the Claude behind it keeps running.

   Upstream reads a page that boots with no channel as "the client reloaded"
   and closes every channel of that comms object, which stops its claude.exe
   (the init sweep). For a reload of ours the comms object instead keeps the
   channel (`keeps`, edits/sweep.js), holds what the CLI says meanwhile (`hold`,
   edits/send.js), names the channel to the new page (`reply`, in its
   init_response, edits/reply.js) so the page launches on that same id
   (edits/adopt.js), and on that launch_claude replays what the page missed
   instead of starting a process (`take`, edits/launch.js).

   The draft the old page had typed travels by a key of the panel's own
   choosing, handed back in the same init_response. A page that never comes
   back for its channel lets go of it after a while: the held frames go, and
   the channel is closed the way upstream would have closed it. */
globalThis.__ccLiveHand = globalThis.__ccLiveHand || (function () {
    var F = globalThis.__ccLiveFrames, log = globalThis.__ccLiveLog;
    var WAIT_MS = 60000;
    var kept = new Map();   // comms -> { channelId, draft, pre, held, timer }

    /* No page shows this channel, so nothing is told: the process just ends. */
    function close(comms, channelId) {
        F.note(comms, { type: "close_channel", channelId: channelId });
        if (!comms.channels || !comms.channels.has(channelId)) return;
        try { Promise.resolve(comms.closeChannel(channelId, false)).catch(function () {}); } catch (e) {}
    }

    function drop(comms) {
        var r = kept.get(comms);
        if (!r) return null;
        kept.delete(comms);
        clearTimeout(r.timer);
        return r;
    }

    /* Before the panel's html is replaced. No channel: only the draft key. */
    function begin(comms, channelId, draft) {
        if (!comms) return;
        drop(comms);
        var live = !!(channelId && comms.channels && comms.channels.has(channelId));
        var r = { channelId: live ? channelId : undefined, draft: draft, pre: [], held: [], timer: null };
        if (live) r.pre = F.catchUp(comms, channelId);
        r.timer = setTimeout(function () {
            if (kept.get(comms) !== r) return;
            kept.delete(comms);
            if (r.channelId) { log("the reloaded panel never asked for channel " + r.channelId + "; it is closed"); close(comms, r.channelId); }
        }, WAIT_MS);
        kept.set(comms, r);
        log(live ? "panel reloads; channel " + channelId + " kept running" : "panel reloads; no Claude running in it");
    }

    function keeps(comms) {
        var r = kept.get(comms);
        return !!(r && r.channelId);
    }

    /* For the new page's init_response. */
    function reply(comms) {
        var r = kept.get(comms);
        if (!r) return undefined;
        if (!r.channelId) drop(comms);   // nothing to adopt: the draft key was all
        return { channelId: r.channelId, draft: r.draft };
    }

    function hold(comms, frame) {
        F.note(comms, frame);
        if (globalThis.__ccLiveRestart) globalThis.__ccLiveRestart.poke();
        var r = kept.get(comms);
        if (!r || !r.channelId || !frame || frame.channelId !== r.channelId) return false;
        r.held.push(frame);
        return true;
    }

    /* launch_claude from the new page. True: handled here, no process starts. */
    function take(comms, launch) {
        var r = kept.get(comms);
        if (!r || !r.channelId) return false;
        drop(comms);
        var id = launch && launch.channelId;
        var ch = comms.channels && comms.channels.get(r.channelId);
        var same = id === r.channelId && ch && (!launch.resume || !ch.sessionId || launch.resume === ch.sessionId);
        if (!same) {
            log("the reloaded panel launched " + id + ", not the kept channel " + r.channelId + "; that one is closed");
            close(comms, r.channelId);
            return false;
        }
        var heldAsks = new Set(r.held.map(function (f) { return f.requestId; }));
        var again = F.asks(comms).filter(function (f) { return !heldAsks.has(f.requestId); });
        F.hush(true);
        try { r.pre.concat(r.held, again).forEach(function (f) { comms.send(f); }); }
        finally { F.hush(false); }
        log("channel " + id + " taken back: " + r.pre.length + " caught up, " + r.held.length + " held, " + again.length + " asked again");
        return true;
    }

    /* The reload did not happen after all. */
    function cancel(comms) { drop(comms); }

    return { begin: begin, cancel: cancel, keeps: keeps, reply: reply, hold: hold, take: take };
})();
