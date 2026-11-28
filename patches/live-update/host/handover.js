/* live-update, host: one panel reloads, and the Claude behind it keeps running.

   Upstream reads a page that boots with no channel as "the client reloaded"
   and sweeps what the old page left (the init sweep): it closes every channel
   of that comms object, which stops its claude.exe, and rejects every request
   the page never answered. For a reload of ours the sweep runs as always but
   spares the kept channel (`keeps`, edits/sweep.js) and the requests it is
   waiting on (`spare`, edits/spare.js) - a permission prompt is one. The comms
   object holds what the CLI says meanwhile (`hold`, edits/send.js), names the
   channel to the new page (`reply`, in its init_response, edits/reply.js) so
   the page launches on that same id (edits/adopt.js), and on that
   launch_claude replays what the page missed instead of starting a process
   (`take`, edits/launch.js).

   The draft the old page had typed travels by a key of the panel's own
   choosing, handed back in the same init_response. A page that never comes
   back for its channel lets go of it after a while: the held frames go, and
   the channel is closed the way upstream would have closed it. */
globalThis.__ccLiveHand = globalThis.__ccLiveHand || (function () {
    var F = globalThis.__ccLiveFrames, log = globalThis.__ccLiveLog;
    var WAIT_MS = 60000;
    var kept = new Map();   // comms -> { channelId, sessionId, draft, pre, held, timer }

    /* No page shows this channel, so nothing is told: the process just ends.
       Settles once it is gone: upstream keeps the id taken until then. */
    function close(comms, channelId) {
        F.note(comms, { type: "close_channel", channelId: channelId });
        if (!comms.channels || !comms.channels.has(channelId)) return Promise.resolve();
        try { return Promise.resolve(comms.closeChannel(channelId, false)).catch(function () {}); }
        catch (e) { return Promise.resolve(); }
    }

    function drop(comms) {
        var r = kept.get(comms);
        if (!r) return null;
        kept.delete(comms);
        clearTimeout(r.timer);
        return r;
    }

    /* Before the panel's html is replaced, with what its page showed
       (panel/reload.js): the channel, the session, the draft's key. No
       channel: only the draft key. */
    function begin(comms, shown) {
        if (!comms) return;
        drop(comms);
        var channelId = shown.channelId;
        var live = !!(channelId && comms.channels && comms.channels.has(channelId));
        var r = { channelId: live ? channelId : undefined, sessionId: shown.sessionId, draft: shown.draft, pre: [], held: [], timer: null };
        if (live) r.pre = F.catchUp(comms, channelId);
        r.timer = setTimeout(function () {
            if (kept.get(comms) !== r) return;
            kept.delete(comms);
            if (r.channelId) { log("the reloaded panel never asked for channel " + r.channelId + "; it is closed"); close(comms, r.channelId); }
        }, WAIT_MS);
        kept.set(comms, r);
        log(live ? "panel reloads; channel " + channelId + " kept running" : "panel reloads; no Claude running in it");
    }

    function keeps(comms, channelId) {
        var r = kept.get(comms);
        return !!(r && r.channelId && r.channelId === channelId);
    }

    /* The requests of the kept channel still waiting for an answer. */
    function waiting(comms, r) {
        return F.asks(comms).filter(function (f) { return f.channelId === r.channelId; });
    }

    /* The init sweep is about to reject `doomed`, every request the old page
       left unanswered. The kept channel's are its new page's to answer: taken
       off that list and left waiting; the rest go as upstream lets them go.
       False when nothing is kept: upstream clears them all, as always. */
    function spare(comms, doomed) {
        var r = kept.get(comms), all = comms.outstandingRequests;
        if (!r || !r.channelId || !all) return false;
        var mine = new Set(waiting(comms, r).map(function (f) { return f.requestId; }));
        Array.from(all.keys()).forEach(function (id) {
            if (!mine.has(id)) { all.delete(id); return; }
            var at = doomed.indexOf(all.get(id));
            if (at >= 0) doomed.splice(at, 1);
        });
        return true;
    }

    /* For the new page's init_response. */
    function reply(comms) {
        var r = kept.get(comms);
        if (!r) return undefined;
        if (!r.channelId) drop(comms);   // nothing to adopt: the draft key was all
        return { channelId: r.channelId, draft: r.draft };
    }

    /* A frame for the kept channel while its page reloads. True: held here. */
    function hold(comms, frame) {
        var r = kept.get(comms);
        if (!r || !r.channelId || !frame || frame.channelId !== r.channelId) return false;
        r.held.push(frame);
        return true;
    }

    /* Why the new page's launch is not one for the kept channel, if it is not:
       it has to be on that id, for the conversation the old page showed. */
    function mismatch(comms, r, launch) {
        if (!comms.channels || !comms.channels.has(r.channelId)) return "it ended while its panel reloaded";
        if (launch.channelId !== r.channelId) return "the reloaded panel launched " + launch.channelId;
        if ((launch.resume || null) !== (r.sessionId || null)) return "the reloaded panel opened another conversation";
        return null;
    }

    /* launch_claude from the new page; edits/launch.js waits for the answer.
       True: handled here, no process starts. False: upstream launches - once
       a kept channel the page did not ask for is gone, because upstream
       refuses a launch on an id that is still taken. */
    function take(comms, launch) {
        var r = kept.get(comms);
        if (!r || !r.channelId) return Promise.resolve(false);
        drop(comms);
        var why = mismatch(comms, r, launch);
        if (why) {
            log("channel " + r.channelId + " is not taken back: " + why);
            return close(comms, r.channelId).then(function () { return false; });
        }
        /* A request goes last, and only if it still waits: one asked during
           the reload may have been answered or cancelled since. */
        var held = r.held.filter(function (f) { return f.type !== "request"; });
        var asks = waiting(comms, r);
        F.hush(true);
        try { r.pre.concat(held, asks).forEach(function (f) { comms.send(f); }); }
        finally { F.hush(false); }
        log("channel " + r.channelId + " taken back: " + r.pre.length + " caught up, " + held.length + " held, " + asks.length + " asked again");
        return Promise.resolve(true);
    }

    /* The reload did not happen after all. */
    function cancel(comms) { drop(comms); }

    return { begin: begin, cancel: cancel, keeps: keeps, spare: spare, reply: reply, hold: hold, take: take };
})();
