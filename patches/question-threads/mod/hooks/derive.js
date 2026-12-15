/* question-threads: a session's questions, as its event files tell them.

   Every event is a file of its own, <sid>/<side>.<id>.json, written once and
   never changed: "claude" files only by the mod (in the chat's CLI), "adi"
   files only by the editor's host, for the person. Nothing is ever read,
   changed and written back, so no two writers - two windows, two CLIs, a
   crash half way - can lose each other's events. A question's story is the
   events of both sides merged by time, every event with { id, at }:
     { kind: "open", title, text }            a question opens (either side)
     { kind: "msg", thread, text, status? }   a message; Claude's may say "done"
     { kind: "status", thread, status }       "adi" (waits for the person) or "done"
     { kind: "told", ids }                    the person's events Claude now has
   `thread` is the id of the question's open event.

   A question's number is its place among the opens by time, so the two
   writers never hand out the same one, and since a later write has a later
   time a number stays as given. Each writer stamps its events with stamp(),
   later than every event it has read, either side's: so an event always
   comes after what it answers, even within one clock tick or when the clock
   was set back meanwhile.

   One copy, three readers: the mod imports it for its tools, and patch.ps1
   puts the same text into the panel and the host. So it sets a global and
   exports nothing, which all three can load. */
globalThis.__ccQTDerive = globalThis.__ccQTDerive || (function () {
    var STATUS = { adi: true, done: true };

    function tagged(list, from) {
        return (Array.isArray(list) ? list : []).filter(function (e) {
            return e && typeof e.id === "string" && typeof e.at === "string";
        }).map(function (e) { return { e: e, from: from }; });
    }

    function byTime(a, b) {
        if (a.e.at !== b.e.at) return a.e.at < b.e.at ? -1 : 1;
        return a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0;
    }

    function toldIds(adi) {
        var told = new Set();
        tagged(adi, "adi").forEach(function (x) {
            if (x.e.kind === "told" && Array.isArray(x.e.ids)) x.e.ids.forEach(function (id) { told.add(id); });
        });
        return told;
    }

    function make(told) {
        function message(e, from) {
            return { id: e.id, from: from, at: e.at, text: String(e.text || ""), told: from !== "adi" || told.has(e.id) };
        }

        function open(map, x) {
            map.set(x.e.id, {
                id: x.e.id, n: map.size + 1, title: String(x.e.title || ""), at: x.e.at, by: x.from,
                status: x.from === "adi" ? "work" : "adi", messages: [message(x.e, x.from)]
            });
        }

        return function apply(map, x) {
            var e = x.e;
            if (e.kind === "open") { if (!map.has(e.id)) open(map, x); return; }
            var t = map.get(e.thread);
            if (!t) return;
            if (e.kind === "msg") {
                t.messages.push(message(e, x.from));
                t.status = x.from === "adi" ? "work" : e.status === "done" ? "done" : "adi";
            } else if (e.kind === "status" && STATUS[e.status]) {
                t.status = e.status;
                t.messages.push({ id: e.id, from: "sys", by: x.from, at: e.at, status: e.status });
            }
        };
    }

    function finish(t) {
        t.unsent = t.messages.filter(function (m) { return m.from === "adi" && !m.told; }).length;
        t.state = t.unsent ? "unsent" : t.status;
        var said = t.messages.filter(function (m) { return m.from !== "sys"; });
        t.last = said[said.length - 1] || null;
        return t;
    }

    /* The questions, by number, each with its messages in order and its state:
       "adi" (waits for the person), "unsent" (something of the person's not
       handed to Claude yet), "work" (Claude's turn) or "done". */
    function threads(claude, adi) {
        var all = tagged(claude, "claude").concat(tagged(adi, "adi"));
        all.sort(byTime);
        var map = new Map(), apply = make(toldIds(adi));
        all.forEach(function (x) { apply(map, x); });
        return Array.from(map.values()).map(finish);
    }

    /* The time for a writer's next event: now, or just after the latest of
       the events it has read (both sides'). */
    function stamp(seen) {
        var last = "";
        (seen || []).forEach(function (e) { if (e && typeof e.at === "string" && e.at > last) last = e.at; });
        var now = new Date().toISOString();
        return now > last ? now : new Date(Date.parse(last) + 1).toISOString();
    }

    /* The text Claude reads for the person's message m in question t. */
    function prompt(t, m) {
        return "[Question " + t.n + ": " + t.title + "]\n" + m.text;
    }

    return { threads: threads, stamp: stamp, prompt: prompt };
})();
