/* The buttons and the live updates.   node patches/created-files/tests/live.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { statusDir, stateDir, trashed, editor, touch, state, append, gone, panel, send, until, open, wait, run } = require('./harness');

/* The answer to a delete, or to a copy: a fresh list can come before it. */
const reported = (view) => view.heard((m) => 'failed' in m);
const copied = (view) => view.heard((m) => m.copied > 0);

run({
  async 'delete reaches only a file on this chat\'s list'() {
    const mine = touch('del', 'mine.txt');
    const other = touch('del', 'not-listed.txt');
    state('del', [mine]);
    const { view } = await open('del');
    const after = reported(view);
    send(view, { op: 'delete', path: other });
    send(view, { op: 'delete', path: mine.toUpperCase() });
    assert.strictEqual((await after).failed, 0);
    assert.deepStrictEqual(trashed.splice(0), [mine]);
    assert.ok(fs.existsSync(other), 'a path off the list is left alone');
    gone('del', mine);   // the recorder sees it go to the Recycle Bin
    await until(view, (m) => m.total === 0);
    view.dispose();
  },

  async 'a folder the chat made goes whole, unless something not the chat\'s is inside'() {
    const whole = path.dirname(touch('folders', 'whole', 'a.txt'));
    const mixed = path.dirname(touch('folders', 'mixed', 'b.txt'));
    touch('folders', 'mixed', 'theirs.txt');
    state('folders', [whole, mixed], true);
    append('folders', [{ op: 'hole', id: 'H1', path: path.join(mixed, 'theirs.txt') }]);
    const { view, data } = await open('folders');
    assert.strictEqual(data.total, 2);
    const after = reported(view);
    send(view, { op: 'deleteAll', list: data.list });
    const m = await after;
    assert.deepStrictEqual([m.failed, m.kept], [0, 1]);
    assert.deepStrictEqual(trashed.splice(0), [whole]);
    assert.ok(fs.existsSync(mixed));
    view.dispose();
  },

  async 'a big folder shows a page, while copy and delete all cover every file'() {
    const many = Array.from({ length: 320 }, (_, i) => touch('many', `f${i}.txt`));
    state('many', many);
    const { view, data } = await open('many');
    assert.strictEqual(data.files.length, 200);
    assert.deepStrictEqual(data.rows.at(-1), { kind: 'more', key: data.rows.at(-1).key, folder: data.rows.at(-1).folder, depth: 1, left: 120 });
    assert.strictEqual(data.total, 320);
    const paged = view.next();
    send(view, { op: 'more', key: data.rows.at(-1).folder });
    assert.strictEqual((await paged).files.length, 320, 'the next page shows the rest');
    const copy = copied(view);
    send(view, { op: 'copyAll' });
    assert.strictEqual((await copy).copied, 320);
    assert.strictEqual(editor.clipboard.split('\n').length, 320);
    const after = reported(view);
    send(view, { op: 'deleteAll', list: data.list });
    assert.strictEqual((await after).failed, 0);
    assert.strictEqual(trashed.splice(0).length, 320);
    view.dispose();
  },

  async 'a double click on delete is not reported as a failure'() {
    const file = touch('twice', 'a.txt');
    state('twice', [file]);
    const { view } = await open('twice');
    const seen = [];
    const done = new Promise((resolve) => {
      const post = view.webview.postMessage;
      view.webview.postMessage = async (m) => { seen.push(m); if (seen.filter((x) => 'failed' in x).length === 2) resolve(); return post(m); };
    });
    send(view, { op: 'delete', path: file });
    send(view, { op: 'delete', path: file });
    await done;
    await wait(500);
    assert.ok(seen.filter((m) => 'failed' in m).every((m) => m.failed === 0), JSON.stringify(seen.map((m) => m.failed)));
    trashed.splice(0);
    view.dispose();
  },

  async 'the recorder going down reaches every open chat'() {
    const status = path.join(statusDir, 'status.json');
    fs.writeFileSync(status, JSON.stringify({ running: true, pid: process.pid }));
    state('rec1', [touch('rec', 'one.txt')]);
    state('rec2', [touch('rec', 'two.txt')]);
    const first = await open('rec1');
    const second = await open('rec2');
    assert.strictEqual(first.data.running, true);
    assert.strictEqual(second.data.running, true);
    const a = first.view.heard((m) => m.running === false), b = second.view.heard((m) => m.running === false);
    fs.writeFileSync(status, JSON.stringify({ running: false, pid: process.pid }));
    assert.deepStrictEqual([(await a).running, (await b).running], [false, false]);
    const up = first.view.heard((m) => m.running === true);
    fs.writeFileSync(status, JSON.stringify({ running: true, pid: process.pid }));
    assert.strictEqual((await up).running, true);
    const c = first.view.heard((m) => m.running === false);
    fs.writeFileSync(status, JSON.stringify({ running: true, pid: 4194300 }));   // a crashed recorder
    assert.strictEqual((await c).running, false);
    fs.rmSync(status);
    first.view.dispose(); second.view.dispose();
  },

  async 'the state folder can be removed and the live list recovers'() {
    const a = touch('gone-dir', 'a.txt');
    state('dirgone', [a]);
    const { view } = await open('dirgone');
    const saved = fs.readdirSync(stateDir).map((n) => [n, fs.readFileSync(path.join(stateDir, n))]);
    fs.rmSync(stateDir, { recursive: true, force: true });
    const before = process.cpuUsage();
    await wait(700);
    const used = process.cpuUsage(before);
    assert.ok((used.user + used.system) / 1000 < 350, 'the removed folder must not spin the thread');
    fs.mkdirSync(stateDir, { recursive: true });
    saved.forEach(([n, b]) => fs.writeFileSync(path.join(stateDir, n), b));
    // The folder coming back is read at once (the file as restored), then the new line.
    const pushed = until(view, (m) => m.total === 2);
    state('dirgone', [a, touch('gone-dir', 'b.txt')]);
    await pushed;
    view.dispose();
  },

  async 'a new line is pushed, and a disposed panel hears nothing more'() {
    const a = touch('push', 'a.txt');
    state('push', [a]);
    const { view } = await open('push');
    const pushed = view.next();
    state('push', [a, touch('push', 'b.txt')]);
    assert.strictEqual((await pushed).total, 2);
    view.dispose();
    const before = view.got.length;
    state('push', [a]);
    await wait(900);
    assert.strictEqual(view.got.length, before);
  },

  async 'an action from a panel that never subscribed does nothing'() {
    const file = touch('stranger.txt');
    state('stranger', [file]);
    assert.strictEqual(send(panel(), { op: 'deleteAll' }), true);
    await wait(200);
    assert.ok(fs.existsSync(file));
  }
});
