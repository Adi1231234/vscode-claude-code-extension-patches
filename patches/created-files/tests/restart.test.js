/* A thread that ends: what a new one is told, and when it starts.   node patches/created-files/tests/restart.test.js
   A file of its own: each thread that ends waits longer before the next starts. */
const assert = require('assert');
const { threads, making, touch, ledger, send, until, open, wait, run } = require('./harness');

/* Every file row the dialog shows, folders opened included. */
const shown = (m) => m.files.map((f) => f.name).sort();

run({
  /* The panel says the same chat again whenever its line to the CLI comes back. */
  async 'a new thread shows the open dialog as it was, folders opened included'() {
    const [a, b, c] = [touch('as-was', 'deep', 'a.txt'), touch('as-was', 'deep', 'b.txt'), touch('as-was', 'c.txt')];
    ledger('as-was', [a, c]);
    const { view, data } = await open('as-was');
    assert.deepStrictEqual(shown(data), ['a.txt', 'c.txt']);
    send(view, { op: 'subscribe', sessionId: 'as-was' });
    await wait(300);
    const back = until(view, (m) => m.total === 3 && shown(m).length === 3);
    await threads.at(-1).terminate();
    ledger('as-was', [a, b, c]);
    assert.deepStrictEqual(shown(await back), ['a.txt', 'b.txt', 'c.txt']);
    view.dispose();
  },

  /* The same chats would fill it again: it starts when a panel next asks. */
  async 'a thread out of memory starts again only when a panel asks'() {
    ledger('full', [touch('full', 'a.txt')]);
    const { view } = await open('full');
    const before = threads.length, last = threads.at(-1);
    const full = Object.assign(new Error('Worker terminated due to reaching memory limit'), { code: 'ERR_WORKER_OUT_OF_MEMORY' });
    last.emit('error', full);
    await last.terminate();
    await wait(2500);
    assert.strictEqual(threads.length, before, 'not started again by itself');
    const answered = until(view, (m) => m.total === 1);
    send(view, { op: 'refresh' });
    await answered;
    assert.strictEqual(threads.length, before + 1);
    view.dispose();
  },

  async 'a thread that cannot be made is tried again'() {
    ledger('refused', [touch('refused', 'a.txt')]);
    const { view } = await open('refused');
    const before = threads.length;
    making.refuse = 1;
    const answered = until(view, (m) => m.total === 1);
    await threads.at(-1).terminate();
    await answered;
    assert.strictEqual(threads.length, before + 1);
    view.dispose();
  }
});
