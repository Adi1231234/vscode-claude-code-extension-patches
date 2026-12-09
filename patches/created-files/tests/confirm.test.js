/* "Delete all" moves exactly the list the user confirmed.   node patches/created-files/tests/confirm.test.js */
const assert = require('assert');
const fs = require('fs');
const { trashed, touch, ledger, send, until, open, wait, run } = require('./harness');

const reported = (view) => until(view, (m) => 'failed' in m);

run({
  async 'delete all moves nothing when the list is not the one confirmed'() {
    trashed.splice(0);
    const a = touch('confirm', 'a.txt');
    ledger('confirm', [a]);
    const { view, data } = await open('confirm');
    ledger('confirm', [a, touch('confirm', 'b.txt')]);
    const answer = reported(view);
    send(view, { op: 'deleteAll', list: data.list });
    assert.strictEqual((await answer).failed, 0);
    await wait(400);
    assert.deepStrictEqual(trashed.splice(0), []);
    assert.ok(fs.existsSync(a));
    send(view, { op: 'deleteAll' });
    await wait(400);
    assert.deepStrictEqual(trashed.splice(0), [], 'no confirmation at all moves nothing either');
    view.dispose();
  },

  /* A log a running process keeps writing to: its size changes between the
     confirmation and the fresh look before the move, its path does not. */
  async 'a listed file that keeps growing does not undo the confirmation'() {
    trashed.splice(0);
    const log = touch('grow', 'server.log');
    ledger('grow', [log]);
    const { view, data } = await open('grow');
    fs.appendFileSync(log, 'one more line\n');
    const answer = reported(view);
    send(view, { op: 'deleteAll', list: data.list });
    assert.strictEqual((await answer).total, 0);
    assert.deepStrictEqual(trashed.splice(0), [log]);
    view.dispose();
  }
});
