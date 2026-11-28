/* What holds a restart of the extension host, and the log line that says so.
 *   node patches/live-update/tests/gate.test.js */
const assert = require('assert');
const { RESTART, advance, vs, fresh, script, write, comms, view, run } = require('./harness');

/* New host code on disk: the window wants a restart. */
function changed(dir) {
  write(dir, 'var a=22;', script('/* A */1'));
  globalThis.__ccLiveDecide();
}

/* Nothing restarts for a minute, and the log names why. */
async function waits(why) {
  globalThis.__ccLiveRestart.poke();
  await advance(60000);
  assert.deepStrictEqual(vs.ran, [], why);
  assert.ok(vs.logs.includes('[live-update] the restart waits: ' + why), 'the log says: ' + why);
}

async function restarts(why) {
  globalThis.__ccLiveRestart.poke();
  await advance(12000);
  assert.deepStrictEqual(vs.ran, [RESTART], why);
}

run({
  async 'a sign-in, Remote Control connecting or a process starting holds it'() {
    const dir = fresh();
    const q = {}, ch = { atRest: true, query: q, remoteControlState: { status: 'connecting' } };
    const c = comms({ c1: ch });
    c.activeOAuthQuery = q;
    view({}, c);
    changed(dir);
    await waits('a sign-in is running');
    c.activeOAuthQuery = null;
    await waits('Remote Control is connecting');
    ch.remoteControlState = { status: 'connected' };
    c.pendingChannels.set('p1', { processStarted: true });
    await waits('a Claude is starting');
    c.pendingChannels.clear();
    await restarts('a connected Remote Control does not hold it');
  },

  async 'a working Claude is named, and the reason is logged once'() {
    const dir = fresh();
    const ch = { atRest: false, sessionId: 'abc' };
    view({}, comms({ c1: ch }));
    changed(dir);
    await waits('a Claude is working in abc');
    await waits('a Claude is working in abc');
    assert.strictEqual(vs.logs.filter((l) => /waits:/.test(l)).length, 1, 'said once while it stays the same');
    ch.atRest = true;
    await restarts('at rest');
  },

  async 'a debug session holds it until it ends'() {
    const dir = fresh();
    view({}, comms({ c1: { atRest: true } }));
    vs.debug.activeDebugSession = {};
    changed(dir);
    await waits('a debug session is running');
    vs.debug.activeDebugSession = undefined;
    vs.debugEnd();
    await advance(12000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
  }
});
