/* The reading runs on a thread of its own.   node patches/created-files/tests/thread.test.js */
const assert = require('assert');
const { threads, swap, touch, ledger, panel, send, until, open, wait, run } = require('./harness');

run({
  async 'no thread starts before a panel asks'() {
    const view = panel();
    view.dispose();
    await wait(100);
    assert.strictEqual(threads.length, 0);
  },

  async 'a thread that ends is started again, and every panel is answered as before'() {
    const [a, b] = [touch('again', 'a.txt'), touch('again', 'b.txt')];
    ledger('again', [a]);
    const { view } = await open('again');
    assert.strictEqual(threads.length, 1);
    const back = until(view, (m) => m.total === 2 && m.rows.some((r) => r.name === 'b.txt'));
    await threads[0].terminate();
    ledger('again', [a, b]);
    await back;   // subscribed and its dialog open again, on the new thread
    assert.strictEqual(threads.length, 2);
    view.dispose();
  },

  async 'the buttons still reach the editor from a new thread'() {
    const file = touch('again-delete', 'a.txt');
    ledger('again-delete', [file]);
    const { view } = await open('again-delete');
    const answered = until(view, (m) => m.total === 1);
    await threads.at(-1).terminate();
    await answered;   // the new thread, started again after a wait that grows when it keeps ending
    const after = until(view, (m) => 'failed' in m);
    send(view, { op: 'delete', path: file });
    assert.strictEqual((await after).total, 0);
    view.dispose();
  },

  /* The panels then reload, and ask the new copy. */
  async 'a copy swapped in while the editor runs ends the old thread, and the new copy answers'() {
    ledger('replaced', [touch('replaced', 'a.txt')]);
    const { view: old } = await open('replaced');
    const before = threads.length, ended = new Promise((r) => threads.at(-1).once('exit', r));
    swap();
    await ended;
    await wait(1500);
    assert.strictEqual(threads.length, before, 'the old copy starts no other');
    const { data } = await open('replaced');
    assert.strictEqual(data.total, 1);
    assert.strictEqual(threads.length, before + 1);
    old.dispose();   // the old panel's own close reaches the new copy's thread harmlessly
  }
});
