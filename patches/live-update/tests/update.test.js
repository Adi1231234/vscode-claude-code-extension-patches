/* A change on disk, and what the window does about it.
 *   node patches/live-update/tests/update.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { advance, vs, fresh, bundle, script, comms, view, run } = require('./harness');

const RESTART = 'workbench.action.restartExtensionHost';
const write = (dir, host, runText) => fs.writeFileSync(path.join(dir, 'extension.js'), bundle(host, runText));
const reloads = (v) => v.posted.filter((m) => m.type === 'ccLiveReload').length;

/* A module whose global holds something open, and says when it lets go. */
function module(dir, version) {
  fs.writeFileSync(path.join(dir, 'cc-host', 'demo.js'),
    'globalThis.__ccDemo = { version: ' + version + ', dispose: function () { globalThis.__ccDemoGone = (globalThis.__ccDemoGone || 0) + 1; } };');
}

run({
  async 'a panel built after the panel scripts changed gets the new ones'() {
    const dir = fresh();
    assert.strictEqual(globalThis.__ccLivePanel('N'), undefined, 'unchanged: the template keeps its own');
    write(dir, 'var a=1;', script('/* B */22'));
    assert.strictEqual(globalThis.__ccLivePanel('N'), '<script nonce="N">/* B */22</script>');
    write(dir, 'var a=2;', script('/* C */333'));
    assert.strictEqual(globalThis.__ccLivePanel('N'), undefined, 'host code changed too: it waits for the restart');
  },

  async 'new panel scripts or a new webview bundle reload every panel'() {
    const dir = fresh();
    const v = view({}, comms());
    write(dir, 'var a=1;', script('/* B */22'));
    globalThis.__ccLiveDecide();
    assert.strictEqual(reloads(v), 1);
    globalThis.__ccLiveDecide();
    assert.strictEqual(reloads(v), 1, 'the same files again: nothing');
    fs.writeFileSync(path.join(dir, 'webview', 'index.js'), 'web22');
    globalThis.__ccLiveDecide();
    assert.strictEqual(reloads(v), 2);
    assert.deepStrictEqual(vs.ran, []);
  },

  async 'a host module is swapped in place, then the panels reload'() {
    const dir = fresh();
    module(dir, 1);
    globalThis.__ccHostModules.load('demo', require, dir);
    const v = view({}, comms());
    module(dir, 22);
    globalThis.__ccLiveDecide();
    assert.strictEqual(globalThis.__ccDemo.version, 22);
    assert.strictEqual(globalThis.__ccDemoGone, 1, 'the old copy was let go');
    assert.strictEqual(reloads(v), 1);
    assert.deepStrictEqual(vs.ran, []);
  },

  async 'a module that does not compile waits for a restart'() {
    const dir = fresh();
    module(dir, 1);
    globalThis.__ccHostModules.load('demo', require, dir);
    fs.writeFileSync(path.join(dir, 'cc-host', 'demo.js'), 'globalThis.__ccDemo = {');
    globalThis.__ccLiveDecide();
    assert.strictEqual(globalThis.__ccDemo.version, 1, 'the old copy still runs');
    assert.strictEqual(vs.shown.length, 1);
  },

  async 'new host code restarts the host only once no Claude works'() {
    const dir = fresh();
    const ch = { atRest: false };
    const v = view({}, comms({ c1: ch }));
    write(dir, 'var a=22;', script('/* A */1'));
    globalThis.__ccLiveDecide();
    assert.strictEqual(reloads(v), 0, 'the panels wait for the restart');
    assert.strictEqual(vs.shown.length, 1, 'the notification says so');
    await advance(60000);
    assert.deepStrictEqual(vs.ran, [], 'a turn runs');
    ch.atRest = true;
    globalThis.__ccLiveRestart.poke();
    await advance(5000);
    assert.deepStrictEqual(vs.ran, [], 'quiet for a while first');
    await advance(6000);
    assert.deepStrictEqual(v.posted.map((m) => m.type), ['ccLiveStash'], 'drafts are kept first');
    await advance(1000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
  },

  async 'Remote Control or a process starting holds the restart too'() {
    const dir = fresh();
    const ch = { atRest: true, remoteControlState: { status: 'connected' } };
    const c = comms({ c1: ch });
    c.pendingChannels.set('p1', { processStarted: false });
    view({}, c);
    write(dir, 'var a=22;', script('/* A */1'));
    globalThis.__ccLiveDecide();
    await advance(60000);
    assert.deepStrictEqual(vs.ran, [], 'the phone is still connected');
    ch.remoteControlState = { status: 'disconnected' };
    c.pendingChannels.set('p1', { processStarted: true });
    globalThis.__ccLiveRestart.poke();
    await advance(60000);
    assert.deepStrictEqual(vs.ran, [], 'a process is starting');
    c.pendingChannels.clear();
    globalThis.__ccLiveRestart.poke();
    await advance(12000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
  },

  async 'a debug session holds the restart until it ends'() {
    const dir = fresh();
    view({}, comms({ c1: { atRest: true } }));
    vs.debug.activeDebugSession = {};
    write(dir, 'var a=22;', script('/* A */1'));
    globalThis.__ccLiveDecide();
    await advance(60000);
    assert.deepStrictEqual(vs.ran, []);
    vs.debug.activeDebugSession = undefined;
    vs.debugEnd();
    await advance(12000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
  },

  async 'a restart something turned down is left to the notification'() {
    const dir = fresh();
    view({}, comms({ c1: { atRest: true } }));
    vs.veto = true;
    write(dir, 'var a=22;', script('/* A */1'));
    globalThis.__ccLiveDecide();
    await advance(12000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
    assert.strictEqual(vs.shown.length, 2, 'the notification asks again');
    globalThis.__ccLiveRestart.poke();
    await advance(60000);
    assert.deepStrictEqual(vs.ran, [RESTART], 'no second try on its own');
    vs.veto = false;
    vs.pick('Restart now');
    await advance(1000);
    assert.deepStrictEqual(vs.ran, [RESTART, RESTART]);
    assert.ok(!vs.logs.some((l) => /failed/.test(l)), 'a restart that happens is not logged as a failure');
  },

  async 'Restart now in the notification does not wait'() {
    const dir = fresh();
    view({}, comms({ c1: { atRest: false } }));
    write(dir, 'var a=22;', script('/* A */1'));
    globalThis.__ccLiveDecide();
    vs.pick('Restart now');
    await advance(1000);
    assert.deepStrictEqual(vs.ran, [RESTART]);
  }
});
