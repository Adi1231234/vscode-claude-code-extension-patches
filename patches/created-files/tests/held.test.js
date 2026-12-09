/* The map that knows its folders.   node patches/created-files/tests/held.test.js */
const assert = require('assert');
const { unit, run } = require('./harness');

unit('held.js');
const H = globalThis.__ccCFHeld;
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const dirs = ['c:\\a', 'c:\\a\\b', 'c:\\a\\b\\c', 'c:\\a\\bb', 'c:\\x', 'c:\\x\\y', 'd:\\z', 'c:'];
// One key in five names a folder others are in: c:\a held as a file, c:\a\f1.txt beside it.
const pick = () => (rnd(5) ? dirs[rnd(dirs.length)] + '\\f' + rnd(30) + '.txt' : dirs[rnd(dirs.length - 1)]);
const scanned = (m, folder) => Array.from(m.keys()).filter((k) => k.startsWith(folder + '\\')).sort();

run({
  async 'a folder holds exactly what a scan of every key finds, through sets, deletes and moves'() {
    for (let round = 0; round < 200; round++) {
      const h = H.create(), m = new Map();
      for (let i = 0; i < 300; i++) {
        const op = rnd(10), k = pick();
        if (op < 6) { h.set(k, i); m.set(k, i); }
        else if (op < 9) assert.strictEqual(h.delete(k), m.delete(k));
        else {   // a folder moved, as moves.js moves it
          const from = dirs[rnd(dirs.length)], to = dirs[rnd(dirs.length)] + '\\m' + rnd(3), keys = h.under(from);
          assert.deepStrictEqual(keys.slice().sort(), scanned(m, from));
          keys.forEach((key) => {
            const v = h.get(key), moved = to + key.slice(from.length);
            h.delete(key); m.delete(key); h.set(moved, v); m.set(moved, v);
          });
        }
        assert.strictEqual(h.size, m.size);
      }
      dirs.forEach((d) => assert.deepStrictEqual(h.under(d).sort(), scanned(m, d)));
    }
  },

  async 'a folder left empty is forgotten, and its chain with it'() {
    const h = H.create();
    ['c:\\p\\q\\r\\one.txt', 'c:\\p\\two.txt', 'c:\\s\\three.txt'].forEach((k) => h.set(k, 1));
    ['c:\\p\\q\\r\\one.txt', 'c:\\p\\two.txt', 'c:\\s\\three.txt'].forEach((k) => h.delete(k));
    assert.strictEqual(h.files.size, 0);
    assert.deepStrictEqual(Array.from(h.dirs).filter(([, kids]) => kids.size), []);
  }
});
