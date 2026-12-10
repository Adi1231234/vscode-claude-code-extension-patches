/* Whether a file a chat's other records name is still the one it made: its
   transcript (transcript.js) or its scratchpad (scratch.js), read for a chat older
   than its recording. What its state file names needs no look (stateReplay.js).
   The same as adi-tools' packages/created-files/stillTheChats.mjs; change the two
   together. */
globalThis.__ccCFStillTheChats = globalThis.__ccCFStillTheChats || (function () {
    var CLOCK_SLACK_MS = 2000;

    /* A file Claude wrote itself is born again at each of its own edits, which
       replace the file whole: it is still the chat's while it was born as the chat
       wrote it. The transcript line comes after the write, by up to 77 s in 6,973
       files on disk (2026-11-20). */
    var WRITTEN_BEFORE_MS = 120000;
    function bornWhileWriting(e, born) {
        return e.writes.some(function (w) { return born >= w - WRITTEN_BEFORE_MS && born <= w + CLOCK_SLACK_MS; });
    }

    /* A file older than the chat's records was overwritten or moved in, not made
       here. A file in the chat's own scratchpad is the chat's by where it is. */
    return function stillTheChats(e, s, start) {
        if (!s.isFile()) return false;
        if (e.op === "scratch") return true;
        if (e.op === "write") return bornWhileWriting(e, Number(s.birthtimeMs));
        return !(Number(s.birthtimeMs) < start - CLOCK_SLACK_MS);
    };
})();
