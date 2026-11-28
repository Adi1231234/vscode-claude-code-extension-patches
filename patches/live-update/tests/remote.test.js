/* Remote Control across a restart of the extension host: noted before it,
 * turned back on after it, once.
 *   node patches/live-update/tests/remote.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { RESTART, MARKS, advance, vs, fresh, script, write, comms, view, run } = require('./harness');

const SID = '0f2c-41aa';
const marked = () => fs.existsSync(path.join(MARKS, SID));

/* The window restarts its host with one chat in it, Remote Control `status`. */
async function restartWith(status) {
  const dir = fresh();
  view({}, comms({ c1: { atRest: true, sessionId: SID, remoteControlState: { status } } }));
  write(dir, 'var a=22;', script('/* A */1'));
  globalThis.__ccLiveDecide();
  await advance(12000);
  assert.deepStrictEqual(vs.ran, [RESTART]);
}

/* The new host launches that chat again, and sends its panel the first frame. */
async function relaunch(status, startup = 'decided') {
  fresh();
  const ch = { sessionId: SID, atRest: true, remoteControlStartup: startup, remoteControlState: { status },
    query: { initializationResult: () => Promise.resolve({}) } };
  const c = comms({ c1: ch });
  c.send({ type: 'request', channelId: 'c1', request: { type: 'update_state' } });
  await advance(0);
  return { c, ch };
}

run({
  async 'a chat with Remote Control on gets it back after the restart, once'() {
    await restartWith('connected');
    assert.ok(marked(), 'noted before the restart');
    const { c } = await relaunch('disconnected');
    assert.deepStrictEqual(c.toggled, [['c1', true]]);
    assert.ok(!marked(), 'a mark is read once');
    c.send({ type: 'request', channelId: 'c1', request: { type: 'update_state' } });
    await advance(0);
    assert.strictEqual(c.toggled.length, 1, 'later frames do not turn it on again');
    assert.deepStrictEqual((await relaunch('disconnected')).c.toggled, [], 'nor does the next launch');
  },

  async 'a chat without Remote Control is not noted'() {
    await restartWith('disconnected');
    assert.ok(!marked());
    assert.deepStrictEqual((await relaunch('disconnected')).c.toggled, []);
  },

  async 'a launch that turned it on itself is left alone'() {
    await restartWith('connected');
    const { c } = await relaunch('connecting');
    assert.deepStrictEqual(c.toggled, []);
    assert.ok(!marked());
    assert.ok(vs.logs.some((l) => l.includes('is connecting after the restart, by itself')));
  },

  async 'a launch still deciding is looked at again on its next frame'() {
    await restartWith('connected');
    const { c, ch } = await relaunch('connecting', 'seeded');
    assert.deepStrictEqual(c.toggled, [], 'upstream is still deciding');
    assert.ok(marked());
    ch.remoteControlStartup = 'decided';
    ch.remoteControlState = { status: 'disconnected' };
    c.send({ type: 'request', channelId: 'c1', request: { type: 'update_state' } });
    await advance(0);
    assert.deepStrictEqual(c.toggled, [['c1', true]]);
  },

  async 'a mark nobody read within a day is dropped'() {
    await restartWith('connected');
    const old = (Date.now() - 2 * 86400000) / 1000;
    fs.utimesSync(path.join(MARKS, SID), old, old);
    assert.deepStrictEqual((await relaunch('disconnected')).c.toggled, []);
    assert.ok(!marked());
  }
});
