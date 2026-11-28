/* live-update, host: what the edits inside upstream's comms class call
   (edits/*.js), one name for all of them.

   `hold` is the edit in send(), so every frame the host sends a panel passes
   it: noted for a page that may reload (frames.js), a sign of life for a
   restart that waits (restart.js), a chance to turn Remote Control back on
   after one (remote.js), and held while its own page reloads (handover.js). */
globalThis.__ccLive = globalThis.__ccLive || (function () {
    var H = globalThis.__ccLiveHand, F = globalThis.__ccLiveFrames, R = globalThis.__ccLiveRestart;
    var C = globalThis.__ccLiveRemote;

    function hold(comms, frame) {
        F.note(comms, frame);
        R.poke();
        C.seen(comms, frame);
        return H.hold(comms, frame);
    }

    return { hold: hold, keeps: H.keeps, spare: H.spare, reply: H.reply, take: H.take };
})();
