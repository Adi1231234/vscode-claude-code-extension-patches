/* live-update, host: the frames a reloaded panel needs to catch up with a
   Claude that kept running.

   The new page loads the conversation from its transcript, which holds every
   finished message. What it does not hold, per channel:
     - the connection status (a `system/status` frame carrying connectSnapshot),
       which the panel waits for before it shows the chat as connected;
     - the turn's `system/init`, which is what marks the panel busy, while a
       turn is open;
     - the message being streamed right now, from its message_start;
   and, per comms object, every `request` still unanswered - a permission
   prompt the new page has to show again.

   Everything the host sends a panel passes `send` (edits/send.js, api.js), so
   it is noted there. While handover.js replays these frames into the new page
   it hushes this, or the replay would be noted a second time. */
globalThis.__ccLiveFrames = globalThis.__ccLiveFrames || (function () {
    var byComms = new WeakMap();   // comms -> { channels: Map(id -> rec), asks: Map(requestId -> frame) }
    var quiet = false;

    function of(comms) {
        var c = byComms.get(comms);
        if (!c) byComms.set(comms, c = { channels: new Map(), asks: new Map() });
        return c;
    }

    function noteIo(c, frame) {
        var m = frame.message, rec = c.channels.get(frame.channelId);
        if (!rec) c.channels.set(frame.channelId, rec = { snap: null, init: null, open: false, stream: null });
        if (m.type === "system" && m.subtype === "status" && m.connectSnapshot) rec.snap = frame;
        else if (m.type === "system" && m.subtype === "init") rec.init = frame;
        else if (m.type === "result") { rec.open = false; rec.stream = null; }
        else if (m.type === "stream_event") {
            var kind = m.event && m.event.type;
            if (kind === "message_start") rec.stream = [];
            if (rec.stream) rec.stream.push(frame);
            if (kind === "message_stop") rec.stream = null;
            rec.open = true;
        } else if (m.type === "assistant" || m.type === "user") rec.open = true;
    }

    function note(comms, frame) {
        if (quiet || !comms || !frame) return;
        var c = of(comms);
        if (frame.type === "io_message" && frame.message && frame.channelId) noteIo(c, frame);
        else if (frame.type === "request" && frame.requestId) {
            c.asks.set(frame.requestId, frame);
            if (c.asks.size > 64) asks(comms);   // a long chat asks thousands of times
        } else if (frame.type === "close_channel") c.channels.delete(frame.channelId);
    }

    /* What brings a new page up to now on this channel, oldest first. */
    function catchUp(comms, channelId) {
        var rec = of(comms).channels.get(channelId), out = [];
        if (!rec) return out;
        if (rec.snap) out.push(rec.snap);
        if (rec.open && rec.init) out.push(rec.init);
        if (rec.open && rec.stream) out = out.concat(rec.stream);
        return out;
    }

    /* The requests still waiting for an answer; the answered ones are let go. */
    function asks(comms) {
        var c = of(comms), waiting = comms.outstandingRequests, out = [];
        c.asks.forEach(function (frame, id) {
            if (waiting && typeof waiting.has === "function" && waiting.has(id)) out.push(frame);
            else c.asks.delete(id);
        });
        return out;
    }

    function hush(on) { quiet = !!on; }

    return { note: note, catchUp: catchUp, asks: asks, hush: hush };
})();
