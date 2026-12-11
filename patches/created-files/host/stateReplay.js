/* One chat's state file applied line by line, in order (adi-tools,
   resources/createdFiles/OWNERSHIP.md "On disk"). There are no other rules: the
   recorder keeps the state, and a line says what changed. `alive` holds what the
   chat made, by lower-cased path, in the shape of a listed file; a folder (`dir`)
   stands for everything under it. A row is replaced, never changed, so a reader
   holding the old one sees the change. The same as adi-tools'
   packages/created-files/ownership/stateReplay.mjs; change the two together. */
globalThis.__ccCFStateReplay = globalThis.__ccCFStateReplay || (function () {
    var breathe = globalThis.__ccCFBreathe;
    var SLICE = 2000;
    var NAMES_AN_ENTRY = new Set(["add", "hole", "remove", "move", "size"]);
    var NAMES_A_PATH = new Set(["add", "hole", "move"]);

    function wellFormed(r) {
        return (!NAMES_AN_ENTRY.has(r.op) || typeof r.id === "string") && (!NAMES_A_PATH.has(r.op) || typeof r.path === "string");
    }
    function bytesOf(r) { return r.bytes >= 0 ? r.bytes : 0; }
    function filesOf(r) { return r.files >= 0 ? r.files : 0; }

    /* The listed-file shape of an `add` line. */
    function row(r) {
        var out = { id: r.id, path: r.path, dir: r.dir === true, t: r.t, op: "made", pid: r.pid, image: r.image || "", size: bytesOf(r) };
        if (r.via) out.via = r.via;   // the chat's tool shell it came from (agents.js)
        if (out.dir) out.files = filesOf(r);
        return out;
    }

    function create() {
        /* holes: made inside a folder of this chat by another chat or a process outside
           every chat, by id: never listed. spawns: the tool shells the chat started, by
           pid. repos: the folders its git made a repository of. */
        var me = { alive: new Map(), folders: new Set(), holes: new Map(), spawns: new Map(), repos: [], start: Infinity };
        var byId = new Map();

        function put(r, touched) {
            var key = r.path.toLowerCase();
            byId.set(r.id, r);
            me.alive.set(key, r);
            if (r.dir) me.folders.add(key);
            touched.add(key);
        }

        function drop(id, touched) {
            var r = byId.get(id);
            if (!r) return null;
            var key = r.path.toLowerCase();
            byId.delete(id);
            me.alive.delete(key);
            me.folders.delete(key);
            touched.add(key);
            return r;
        }

        /* A row is the recorder's to end, with a `remove` line. */
        me.letGo = function () { return true; };

        me.apply = function (r, touched) {
            if (!wellFormed(r)) return;   // a damaged line
            var was;
            switch (r.op) {
                case "state":
                    me.alive.forEach(function (_v, key) { touched.add(key); });
                    me.alive.clear(); me.folders.clear(); me.holes.clear(); me.spawns.clear(); byId.clear();
                    me.repos = [];
                    me.start = Date.parse(r.since || r.t);
                    return;
                case "add":
                    drop(r.id, touched);
                    return put(row(r), touched);
                case "hole":
                    drop(r.id, touched);
                    me.holes.set(r.id, { path: r.path, dir: r.dir === true });
                    return;
                case "remove":
                    me.holes.delete(r.id);
                    drop(r.id, touched);
                    return;
                case "move":
                    var hole = me.holes.get(r.id);
                    if (hole) me.holes.set(r.id, { path: r.path, dir: hole.dir });
                    was = drop(r.id, touched);
                    if (was) put(Object.assign({}, was, { path: r.path }), touched);
                    return;
                case "size":
                    was = drop(r.id, touched);
                    if (was) put(Object.assign({}, was, { size: bytesOf(r) }, was.dir ? { files: filesOf(r) } : {}), touched);
                    return;
                case "spawn":
                    if (Number.isInteger(r.pid)) me.spawns.set(r.pid, (me.spawns.get(r.pid) || []).concat({ pid: r.pid, t: Date.parse(r.t), cmd: r.cmd }));
                    return;
                case "repo":
                    if (typeof r.dir === "string") me.repos.push(r.dir);
            }
        };
        return me;
    }

    function parse(line) {
        if (!line.trim()) return null;
        try {
            var r = JSON.parse(line);
            return r && typeof r === "object" && typeof r.op === "string" ? r : null;
        } catch (e) { return null; }   // the line the recorder is still writing
    }

    /* How a state file is followed (follow.js `kind`). */
    var kind = {
        create: create,
        take: async function (replay, buf) {
            var lines = buf.toString("utf8").split("\n"), touched = new Set();
            for (var i = 0; i < lines.length; i++) {
                if (i % SLICE === SLICE - 1) await breathe();
                var r = parse(lines[i]);
                if (r) replay.apply(r, touched);
            }
            return touched;
        }
    };

    return { kind: kind };
})();
