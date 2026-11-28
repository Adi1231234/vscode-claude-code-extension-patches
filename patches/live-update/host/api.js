/* live-update, host: what the edits inside upstream's comms class call
   (edits/*.js), one name for all of them. */
globalThis.__ccLive = globalThis.__ccLive || (function () {
    var H = globalThis.__ccLiveHand;
    return { hold: H.hold, keeps: H.keeps, reply: H.reply, take: H.take };
})();
