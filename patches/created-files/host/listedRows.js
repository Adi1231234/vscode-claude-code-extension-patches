/* What a followed chat lists, by lower-cased path, and their size in all.
   files.js decides what belongs; this keeps it, and hands out a new array only
   when it changed, so what is made from it (the tree) is made once per change. The
   same as adi-tools' packages/created-files/listedRows.mjs; change the two together. */
globalThis.__ccCFListedRows = globalThis.__ccCFListedRows || (function () {
    /* A row of the chat's state file: there and the chat's, as the recorder says. It is replaced, never changed. */
    function fromState(row) { return row.op === "made"; }

    /* How many files listed rows stand for: a folder the chat made whole, every file under it. */
    function filesIn(rows) {
        var n = 0;
        for (var r of rows) n += r.dir ? (r.files || 0) : 1;
        return n;
    }

    function create() {
        var rows = new Map(), listed = null, bytes = 0;   // each row keeps its own size
        var which = {};   // replaced only when a path joins or leaves the list
        return {
            all: function () { return listed || (listed = Array.from(rows.values())); },
            /* Stays the same object while the same paths are listed, whatever their sizes
               do: what a confirmation is tied to (reader.js). A log a running process keeps
               writing to changes the list on every look. */
            paths: function () { return which; },
            bytes: function () { return bytes; },
            count: function () { return filesIn(this.all()); },
            keys: function () { return rows.keys(); },
            get: function (key) { return rows.get(key); },
            /* Lists what `current` says for each key the filter `allowed`, and takes off
               the rest. sizes: the rows just looked at; a row listed and not looked at
               keeps the size it has. Returns whether the list changed. */
            apply: function (keys, allowed, current, sizes) {
                var changed = false, joined = false;
                keys.forEach(function (k) {
                    var e = allowed.has(k) ? current(k) : undefined, before = rows.get(k), was = before ? before.size || 0 : 0;
                    if (e) {
                        var size = sizes.has(k) ? sizes.get(k) : was;
                        if (before !== e || size !== was) changed = true;
                        if (!before || before.path !== e.path) joined = true;
                        bytes += size - (before ? was : 0);
                        if (!fromState(e)) e.size = size;
                        rows.set(k, e);
                    } else if (before) {
                        changed = joined = true;
                        bytes -= was;
                        rows.delete(k);
                    }
                });
                if (changed) listed = null;
                if (joined) which = {};
                return changed;
            }
        };
    }

    return { create: create, fromState: fromState, filesIn: filesIn };
})();
