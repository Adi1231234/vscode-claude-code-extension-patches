/* The dialog's tree.   node patches/created-files/tests/tree.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { root, editor, touch, added, state, events, panel, send, until, open, wait, run } = require('./harness');

const shown = (m) => m.rows.map((r) => `${r.depth}:${r.kind === 'more' ? `+${r.left}` : r.name}`);

run({
  async 'a closed dialog gets the count, and no rows'() {
    state('closed', [touch('closed', 'a.txt')]);
    const view = panel(), post = view.webview.postMessage;
    // The first answer, however long the thread takes to start; then a moment for any other.
    const answered = new Promise((resolve) => { view.webview.postMessage = (m) => { resolve(); return post(m); }; });
    send(view, { op: 'subscribe', sessionId: 'closed' });
    await answered;
    await wait(400);
    assert.ok(view.got.every((m) => m.total === 1 && !m.rows));
    view.dispose();
  },

  async 'a folder holding only the next folder is one row, which keeps every level'() {
    const x = touch('tree', 'a', 'b', 'c', 'x.txt'), y = touch('tree', 'a', 'b', 'c', 'y.txt'), z = touch('tree', 'z.txt');
    state('tree', [x, y, z]);
    const { view, data } = await open('tree');
    const top = path.join(root, 'tree');
    assert.deepStrictEqual(shown(data).slice(1), ['1:a\\b\\c', '2:x.txt', '2:y.txt', '1:z.txt']);
    assert.strictEqual(data.rows[0].path, top);
    assert.strictEqual(data.rows[0].count, 3);
    const abc = data.rows[1];
    assert.deepStrictEqual(abc.levels.map((l) => l.path), ['a', 'a\\b', 'a\\b\\c'].map((p) => path.join(top, p)));
    view.dispose();
  },

  async 'closing a folder hides what is under it, and opening shows it again'() {
    const x = touch('fold', 'sub', 'x.txt');
    state('fold', [x, touch('fold', 'top.txt')]);
    const { view, data } = await open('fold');
    const sub = data.rows.find((r) => r.kind === 'dir' && r.name === 'sub');
    let next = view.next();
    send(view, { op: 'toggle', key: sub.key });
    assert.deepStrictEqual((await next).files.map((f) => f.name), ['top.txt']);
    next = view.next();
    send(view, { op: 'toggle', key: sub.key });
    assert.deepStrictEqual((await next).files.map((f) => f.name), ['x.txt', 'top.txt']);
    view.dispose();
  },

  async 'a folder\'s first level is copied: its files and the first folder of each row under it'() {
    const top = path.join(root, 'items');
    state('items', [touch('items', 'a.txt'), touch('items', 'deep', 'x', 'y', 'z.txt'), touch('items', 'sub', 'b.txt'), touch('items', 'sub', 'c.txt')]);
    const { view, data } = await open('items');
    const row = data.rows.find((r) => r.kind === 'dir' && r.path === top);
    assert.strictEqual(row.items, 3, 'a.txt, deep, sub');
    const ask = async (p) => { const m = view.heard((x) => x.copiedFor === row.key); send(view, { op: 'copyItems', path: p, key: row.key }); return m; };
    assert.strictEqual((await ask(top)).copiedItems, 3);
    assert.deepStrictEqual(editor.clipboard.split('\n'), ['deep', 'sub', 'a.txt'].map((n) => path.join(top, n)));
    assert.strictEqual((await ask(path.join(top, 'deep', 'x'))).copiedItems, 1, 'a folder in the middle of a joined row holds the next one');
    assert.strictEqual(editor.clipboard, path.join(top, 'deep', 'x', 'y'));
    assert.strictEqual((await ask(path.join(top, 'nothing-here'))).copyFailed, true);
    view.dispose();
  },

  async 'a folder the chat made whole is one row with the recorder\'s count, and nothing to open'() {
    const dir = path.dirname(touch('made-whole', 'out', 'a.txt'));
    touch('made-whole', 'out', 'b.txt');
    events('whole', [added(dir, { dir: true, files: 5, bytes: 50 }), added(touch('made-whole', 'top.txt'))]);
    const { view, data } = await open('whole');
    const row = data.rows.find((r) => r.kind === 'dir' && r.whole);
    assert.deepStrictEqual([row.name, row.count, row.items], ['out', 5, 0]);
    assert.deepStrictEqual([data.total, data.bytes], [6, 50]);
    view.dispose();
  }
});