/* A chat followed as its state file grows.   node patches/created-files/tests/follow.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { stateDir, touch, added, state, append, gone, repo, send, until, open, run } = require('./harness');

run({
  async 'a big chat is listed whole at once: what the recorder says needs no look'() {
    const files = Array.from({ length: 700 }, (_, i) => touch('big', `f${String(i).padStart(3, '0')}.txt`));
    state('big', files);
    const { view, data } = await open('big');
    assert.strictEqual(data.checking, 0);
    assert.strictEqual(data.total, 700);
    view.dispose();
  },

  async 'a new line is taken in without the old ones read again'() {
    const a = touch('grow', 'a.txt');
    state('grow', [a]);
    const { view } = await open('grow');
    const b = touch('grow', 'b.txt');
    const next = view.next();
    append('grow', [added(b)]);
    assert.deepStrictEqual((await next).files.map((f) => f.name), ['a.txt', 'b.txt']);
    view.dispose();
  },

  async 'a state file the recorder holds open is heard once it sets its write time'() {
    const a = touch('held', 'a.txt'), b = touch('held', 'b.txt');
    const line = (o) => JSON.stringify(Object.assign({ t: '2026-11-19T00:00:00Z' }, o)) + '\r\n';
    const fd = fs.openSync(path.join(stateDir, 'held.jsonl'), 'a');   // kept open, as the recorder keeps it
    fs.writeSync(fd, line({ op: 'state', v: 1 }) + line(added(a)));
    const { view } = await open('held');
    const pushed = view.next();
    fs.writeSync(fd, line(added(b)));
    fs.futimesSync(fd, new Date(), new Date());
    assert.strictEqual((await pushed).total, 2);
    fs.closeSync(fd);
    view.dispose();
  },

  async 'the size the recorder counted is sent, and follows a new file, a new size and a delete'() {
    const a = touch('size', 'a.bin'), b = touch('size', 'b.bin');
    state('size', []);
    append('size', [added(a, { bytes: 1000 })]);
    const { view, data } = await open('size');
    assert.strictEqual(data.bytes, 1000);
    append('size', [added(b, { bytes: 300 })]);
    assert.strictEqual((await until(view, (m) => m.total === 2)).bytes, 1300);
    append('size', [{ op: 'size', id: added(b).id, bytes: 500 }]);
    assert.strictEqual((await until(view, (m) => m.bytes === 1500)).total, 2);
    gone('size', b);
    assert.strictEqual((await until(view, (m) => m.total === 1)).bytes, 1000);
    view.dispose();
  },

  async 'a file the recorder saw deleted or moved leaves its old place'() {
    const a = touch('outside', 'a.txt'), b = touch('outside', 'b.txt');
    state('outside', [a, b]);
    const { view } = await open('outside');
    gone('outside', a);
    append('outside', [{ op: 'move', id: added(b).id, path: path.join(path.dirname(b), 'c.txt') }]);
    const m = await until(view, (x) => x.files.length === 1 && x.files[0].name === 'c.txt');
    assert.strictEqual(m.total, 1);
    view.dispose();
  },

  async 'a file the chat commits leaves the list, though no line says so'() {
    const r = repo('committed');
    touch('committed', 'seed.txt');
    r.commitAll();
    const mine = touch('committed', 'app.js'), other = touch('committed', 'left.log');
    state('commit', [mine, other]);
    const { view, data } = await open('commit');
    assert.strictEqual(data.total, 2);
    r.git('add', 'app.js');
    r.git('commit', '-qm', 'app');
    const next = view.next();
    send(view, { op: 'refresh' });
    assert.deepStrictEqual((await next).files.map((f) => f.name), ['left.log']);
    view.dispose();
  }
});
