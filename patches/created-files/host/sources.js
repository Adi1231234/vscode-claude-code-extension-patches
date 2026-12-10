/* Everything that says what one chat made, read as one followed record, which is
   what files.js takes: read() and a replay. The same as adi-tools'
   packages/created-files/sources.mjs; change the two together.

   The chat's state file (stateReplay.js) is exact, and where it names a path - or
   a folder above it - its word stands. For a chat whose transcript began before
   recording did for it (or that has no state file), two more records are read: the
   files in its own scratchpad, which are its by place (scratch.js), and the files
   its transcripts say Claude wrote (transcript.js). Commands left no line then, so
   such a chat says its list covers only those (unrecorded) - when it began before
   recording on this machine did. */
globalThis.__ccCFSources = globalThis.__ccCFSources || (function () {
    var F = globalThis.__ccCFFollow, T = globalThis.__ccCFTranscript, S = globalThis.__ccCFScratch;
    var SR = globalThis.__ccCFStateReplay, SF = globalThis.__ccCFStateFiles, St = globalThis.__ccCFStatus;
    var under = globalThis.__ccCFUnderFolder;
    var SLACK_MS = 60000;

    function of(sessionId) {
        var state = F.follow(SF.of(sessionId), SR.kind), scratch = null, transcripts = [];
        var decidedFor = null, unrecorded = false, gaps = [];   // decidedFor: the state's start decided by
        function others() { return (scratch ? [scratch] : []).concat(transcripts); }
        function folders() { return state.replay.folders; }

        /* Another record's file counts where the state names neither it nor a folder above it. */
        function otherRow(key) {
            if (under(folders(), key)) return undefined;
            for (var s of others()) { var e = s.replay.alive.get(key); if (e) return e; }
            return undefined;
        }
        var alive = {
            get: function (key) { return state.replay.alive.get(key) || otherRow(key); },
            has: function (key) { return alive.get(key) !== undefined; },
            entries: function* () {
                yield* state.replay.alive.entries();
                var seen = new Set();
                for (var s of others()) for (var kv of s.replay.alive) {
                    var k = kv[0];
                    if (seen.has(k) || state.replay.alive.has(k) || under(folders(), k)) continue;
                    seen.add(k);
                    yield kv;
                }
            }
        };
        var replay = {
            alive: alive,
            get start() { return state.replay.start; },
            get spawns() { return state.replay.spawns; },
            get repos() { return state.replay.repos; },
            get holes() { return state.replay.holes; },
            get latestAt() { return Math.max.apply(null, [state].concat(others()).map(function (s) { return s.modifiedAt || 0; })); },
            letGo: function (key) {
                var done = true;
                others().forEach(function (s) { if (s.replay.alive.has(key)) done = s.replay.letGo(key) && done; });
                return done;
            }
        };

        /* The transcripts as they are now: a transcript moves with its chat. */
        function place(files) {
            var had = new Map(transcripts.map(function (f) { return [f.file.toLowerCase(), f]; }));
            transcripts = files.map(function (p) { return had.get(p.toLowerCase()) || F.follow(p, T.kind); });
        }

        /* Whether the other records are read too, decided again whenever the state's
           start moves: the panel asks about a new chat before the recorder has written
           anything for it. A start that stays put is not decided again: a chat with no
           state file would look for its transcripts on every read, and lose them when
           they move. Resolves to true when the other records were just let go: what
           they listed has to be looked at again. */
        async function decide() {
            var start = state.replay.start;
            var files = await T.find(sessionId), began = await T.began(files);
            decidedFor = start;
            var had = scratch !== null;
            if (!(began < start - SLACK_MS)) {
                scratch = null; transcripts = []; unrecorded = false;
                return had;
            }
            scratch = scratch || S.source(sessionId);
            place(files);
            unrecorded = began < (await SF.recordingSince()) - SLACK_MS;
            return false;
        }

        async function readOthers(again) {
            var got = [], moved = false;
            if (again) place(await T.find(sessionId));
            for (var f of transcripts) { var r = await f.read(); moved = moved || r === null; got.push(r); }
            if (moved) {   // gone from where it was: read it where it is now
                place(await T.find(sessionId));
                for (var g of transcripts) got.push(await g.read());
            }
            /* After the transcripts: they name the scratchpad (pads.js). */
            var named = [];
            transcripts.forEach(function (t) { t.replay.pads.forEach(function (p) { named.push(p); }); });
            got.push(await scratch.read(again, named));
            return got;
        }

        /* again: look for what no line announces (the dialog was opened). */
        async function read(again) {
            var got = [await state.read()], start = state.replay.start;
            gaps = isFinite(start) ? St.gapsFor(start, replay.latestAt) : [];
            if (decidedFor !== start && await decide()) return null;   // read from the state alone, from now on
            if (scratch) got = got.concat(await readOthers(again));
            if (got.some(function (x) { return x === null; })) return null;
            /* Each read hands back a set of its own: the smaller ones go into the largest
               (a scratchpad's first walk alone names 38,000 files). */
            var touched = got.reduce(function (a, b) { return b.size > a.size ? b : a; });
            got.forEach(function (keys) { if (keys !== touched) keys.forEach(function (k) { touched.add(k); }); });
            return touched;
        }

        return {
            replay: replay, read: read,
            gaps: function () { return gaps; },
            unrecorded: function () { return unrecorded; }
        };
    }

    return { of: of };
})();
