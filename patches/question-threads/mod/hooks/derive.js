/* question-threads: a session's questions, as its two files tell them.

   Each file has one writer: <sid>.claude.json is written only by the mod (in
   the chat's CLI), <sid>.adi.json only by the editor's host, for the person.
   So neither ever writes over the other, and a question's story is the two
   lists of events merged by time, every event with { id, at } (an ISO time):
     { kind: "open", title, text }            a question opens (either side)
     { kind: "msg", thread, text, status? }   a message; Claude's may say "done"
     { kind: "status", thread, status }       "adi" (waits for the person) or "done"
   `thread` is the id of the question's open event, and the person's events
   carry `told`: true once Claude has them.

   A question's number is its place among the opens by time, so the two
   writers never hand out the same one, and since a later write has a later
   time a number stays as given. (Only two opens on both sides within the
   same few milliseconds could still swap places.)

   One copy, three readers: the mod imports it for its tools, and patch.ps1
   puts the same text into the panel and the host. So it sets a global and
   exports nothing, which all three can load. */
globalThis.__ccQTDerive = globalThis.__ccQTDerive || (function () {
    var STATUS = { adi: true, done: true };

    function tagged(list, from) {
        return (Array.isArray(list) ? list : []).filter(function (e) { return e && typeof e.id === "string"; })
            .map(function (e, i) { return { e: e, from: from, i: i }; });
    }

    /* By time; at the same time, one file's events in their written order,
       and the two files' by id, so every reader agrees. */
    function byTime(a, b) {
        if (a.e.at !== b.e.at) return a.e.at < b.e.at ? -1 : 1;
        if (a.from === b.from) return a.i - b.i;
        return a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0;
    }

    function message(e, from) {
        return { id: e.id, from: from, at: e.at, text: String(e.text || ""), told: from !== "adi" || !!e.told };
    }

    function open(map, x) {
        var e = x.e;
        map.set(e.id, {
            id: e.id, n: map.size + 1, title: String(e.title || ""), at: e.at, by: x.from,
            status: x.from === "adi" ? "work" : "adi", messages: [message(e, x.from)]
        });
    }

    function apply(map, x) {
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
        var map = new Map();
        all.forEach(function (x) { apply(map, x); });
        return Array.from(map.values()).map(finish);
    }

    /* The text Claude reads for the person's message m in question t. */
    function prompt(t, m) {
        return "[Question " + t.n + ": " + t.title + "]\n" + m.text;
    }

    return { threads: threads, prompt: prompt };
})();
