/* An answer from the editor goes back to the thread that asked.   node patches/created-files/tests/answers.test.js
   A file of its own: each thread that ends waits longer before the next starts, and
   this test ends two. */
const assert = require('assert');
const { threads, editor, trashed, touch, ledger, until, open, send, wait, run } = require('./harness');

const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };

run({
  async 'what the editor answers a thread that ended never reaches the new one'() {
    const [a, b] = [touch('stale', 'a.txt'), touch('stale', 'b.txt')];
    ledger('stale', [a, b]);
    const { view } = await open('stale');
    trashed.splice(0);
    const restart = async () => {   // a new thread, whose requests are numbered from 1
      const answered = until(view, (m) => m.total === 2);
      await threads.at(-1).terminate();
      await answered;
    };
    await restart();
    const first = gate();
    editor.hold = first.p;
    send(view, { op: 'delete', path: a });   // this thread's first request, held in the editor
    await wait(300);
    await restart();
    const second = gate();
    editor.hold = second.p;
    const seen = [];
    const post = view.webview.postMessage;
    view.webview.postMessage = async (m) => { seen.push(m); return post(m); };
    send(view, { op: 'delete', path: b });   // the new thread's first request: the same number
    await wait(300);
    first.open();   // the old answer comes now
    await wait(500);
    assert.deepStrictEqual(seen.filter((m) => 'failed' in m), [], 'the new request is still held');
    const after = until(view, (m) => 'failed' in m);
    second.open();
    assert.strictEqual((await after).failed, 0);
    assert.deepStrictEqual(trashed.splice(0).sort(), [a, b].sort());
    editor.hold = null;
    view.dispose();
  }
});
