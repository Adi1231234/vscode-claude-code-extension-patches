/* A map of lower-cased paths that also knows its folders, so a folder move
   (moves.js) reaches only the files under that folder. Going over every file held
   for each move cost 93 s of the first read of a chat holding 1.8 million files
   through 675 moves (measured 2026-12-09). A Map in every other way, so what reads
   a replay's maps needs no change. Paths are Windows paths: folders end at "\".
   The same as adi-tools' packages/created-files/held.mjs; change the two together. */
globalThis.__ccCFHeld = globalThis.__ccCFHeld || (function () {
    var SEP = "\\";
    function parentOf(key) { var i = key.lastIndexOf(SEP); return i < 0 ? "" : key.slice(0, i); }

    class Held extends Map {
        constructor() {
            super();
            this.files = new Map();   // folder -> the keys directly in it
            this.dirs = new Map();    // folder -> the folders directly in it
        }

        set(key, value) {
            if (!super.has(key)) this.link(key);
            return super.set(key, value);
        }

        delete(key) {
            if (!super.delete(key)) return false;
            this.unlink(key);
            return true;
        }

        clear() {
            super.clear();
            this.files.clear();
            this.dirs.clear();
        }

        /* Every key under `folder` (lower-cased, no "\" at its end), at any depth. */
        under(folder) {
            var out = [], stack = [folder];
            while (stack.length) {
                var at = stack.pop(), files = this.files.get(at), dirs = this.dirs.get(at);
                if (files) files.forEach(function (k) { out.push(k); });
                if (dirs) dirs.forEach(function (d) { stack.push(d); });
            }
            return out;
        }

        link(key) {
            var dir = parentOf(key), files = this.files.get(dir);
            if (!files) this.files.set(dir, (files = new Set()));
            files.add(key);
            for (var d = dir; d;) {   // the folder's chain up to the drive, as far as it is not known yet
                var up = parentOf(d), kids = this.dirs.get(up);
                if (!kids) this.dirs.set(up, (kids = new Set()));
                if (kids.has(d)) return;
                kids.add(d);
                d = up;
            }
        }

        /* A folder left with no file and no folder is forgotten, and so on up. */
        unlink(key) {
            var d = parentOf(key), files = this.files.get(d);
            files.delete(key);
            if (files.size) return;
            this.files.delete(d);
            while (d && !this.files.has(d) && !(this.dirs.get(d) || { size: 0 }).size) {
                this.dirs.delete(d);
                var up = parentOf(d);
                this.dirs.get(up).delete(d);
                d = up;
            }
        }
    }

    return { create: function () { return new Held(); } };
})();
