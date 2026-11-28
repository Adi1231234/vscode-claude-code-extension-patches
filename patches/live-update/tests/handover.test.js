/* A panel reloads and its Claude keeps running.
 *   node patches/live-update/tests/handover.test.js */
const assert = require('assert');
const { advance, fresh, comms, ask, view, io, run } = require('./harness');

const start = (m) => io('c1', { type: 'stream_event', event: { type: m } });
const delta = (t) => io('c1', { type: 'stream_event', event: { type: 'content_block_delta', delta: { text: t } } });
const H = () => globalThis.__ccLiveHand, L = () => globalThis.__ccLive;

/* A chat mid-turn: connected, its turn started, a message half streamed. */
function midTurn() {
  fresh();
  const c = comms({ c1: { atRest: false, sessionId: 's1' } });
  const status = io('c1', { type: 'system', subtype: 'status', connectSnapshot: { ok: 1 } });
  const init = io('c1', { type: 'system', subtype: 'init' });
  [status, init, start('message_start'), delta('a')].forEach((f) => c.send(f));
  c.out.length = 0;
  return { c, status, init };
}

/* Its panel reloads (what panel/reload.js reports), and the new page asks. */
const reloads = (c, draft = 'k') => H().begin(c, { channelId: 'c1', sessionId: 's1', draft });
const relaunch = (c, launch = { channelId: 'c1', resume: 's1' }) => L().take(c, launch);

run({
  async 'the new page gets the channel id, the draft key, then what it missed'() {
    const { c, status, init } = midTurn();
    reloads(c, 'k1');
    c.init();
    assert.deepStrictEqual(c.closed, [], 'the init sweep spares the kept channel');
    assert.deepStrictEqual(L().reply(c), { channelId: 'c1', draft: 'k1' });
    const later = delta('b'), other = io('c2', { type: 'assistant' });
    c.send(later);
    c.send(other);
    assert.deepStrictEqual(c.out, [other], 'only the kept channel is held');
    assert.strictEqual(await relaunch(c), true, 'no process starts');
    const kinds = c.out.slice(1).map((f) => f.message.subtype || f.message.event.type);
    assert.deepStrictEqual(kinds, ['status', 'init', 'message_start', 'content_block_delta', 'content_block_delta']);
    assert.strictEqual(c.out[1], status);
    assert.strictEqual(c.out[2], init);
    assert.strictEqual(c.out[5], later);
    assert.strictEqual(L().keeps(c, 'c1'), false);
  },

  async 'the rest of what the old page left is swept as always'() {
    const { c } = midTurn();
    c.channels.set('c2', { atRest: true });
    c.pendingChannels.set('p1', {});
    reloads(c);
    c.init();
    assert.deepStrictEqual(c.closed, ['c2', 'p1']);
    assert.ok(c.channels.has('c1'));
  },

  async 'a finished message and a finished turn are not replayed'() {
    const { c } = midTurn();
    c.send(start('message_stop'));
    c.send(io('c1', { type: 'result' }));
    c.out.length = 0;
    reloads(c);
    await relaunch(c);
    assert.deepStrictEqual(c.out.map((f) => f.message.subtype), ['status']);
  },

  async 'only the kept channel\'s questions still waiting are asked again'() {
    const { c } = midTurn();
    const before = ask(c, 'r1', 'c1'), answered = ask(c, 'r2', 'c1');
    const other = ask(c, 'r3', 'c2'), page = ask(c, 'r4', undefined);
    c.outstandingRequests.delete('r2');
    reloads(c);
    c.init();
    assert.deepStrictEqual([before, other, page].map((r) => !!r.rejected), [false, true, true],
      'the old page\'s other requests are rejected as upstream rejects them');
    const during = ask(c, 'r5', 'c1');
    ask(c, 'r6', 'c1');
    c.outstandingRequests.delete('r6');   // cancelled while the page was away
    c.out.length = 0;
    await relaunch(c);
    assert.deepStrictEqual(c.out.filter((f) => f.type === 'request').map((f) => f.requestId), ['r1', 'r5']);
    assert.strictEqual(c.out[c.out.length - 1].requestId, 'r5', 'questions go last');
    assert.ok(!during.rejected && !answered.rejected);
  },

  async 'a launch on another channel closes the kept one'() {
    const { c } = midTurn();
    reloads(c);
    assert.strictEqual(await relaunch(c, { channelId: 'zz', resume: 's1' }), false, 'upstream launches as always');
    assert.deepStrictEqual(c.closed, ['c1']);
  },

  async 'another conversation on the kept id waits until the kept one is gone'() {
    const { c } = midTurn();
    let gone;
    c.closeChannel = function (id) {
      this.closed.push(id);
      return new Promise((r) => { gone = () => { this.channels.delete(id); r(); }; });
    };
    reloads(c);
    let answer = null;
    relaunch(c, { channelId: 'c1' }).then((v) => { answer = v; });   // a new chat took the id
    await advance(0);
    assert.deepStrictEqual(c.closed, ['c1'], 'not adopted by the wrong conversation');
    assert.strictEqual(answer, null, 'upstream would refuse an id still taken');
    gone();
    await advance(0);
    assert.strictEqual(answer, false);
  },

  async 'a kept Claude that ended meanwhile is launched again by upstream'() {
    const { c } = midTurn();
    reloads(c);
    c.channels.delete('c1');
    assert.strictEqual(await relaunch(c), false);
    assert.deepStrictEqual(c.closed, []);
  },

  async 'a page that never comes back lets go of its channel'() {
    const { c } = midTurn();
    reloads(c);
    await advance(60000);
    assert.deepStrictEqual(c.closed, ['c1']);
    assert.strictEqual(L().keeps(c, 'c1'), false);
  },

  async 'a panel with no Claude only carries its draft key'() {
    fresh();
    const c = comms();
    const r = ask(c, 'r1', undefined);
    H().begin(c, { channelId: undefined, sessionId: undefined, draft: 'k2' });
    c.init();
    assert.ok(r.rejected, 'nothing kept: the sweep is upstream\'s own');
    assert.deepStrictEqual(L().reply(c), { channelId: undefined, draft: 'k2' });
    assert.strictEqual(L().reply(c), undefined, 'read once');
  },

  async 'the panel answer rebuilds it through panel-restart-button'() {
    const { c } = midTurn();
    const built = [];
    const provider = { __ccReloadWebview: (v, sid) => { built.push(sid); return true; } };
    const v = view(provider, c);
    globalThis.__ccLiveViews.reload(provider, v, c, { sessionId: 's1', channelId: 'c1', draft: 'k' });
    assert.deepStrictEqual(built, ['s1']);
    assert.strictEqual(L().keeps(c, 'c1'), true);
    const never = { __ccReloadWebview: () => false };
    globalThis.__ccLiveViews.reload(never, v, c, { sessionId: 's1', channelId: 'c1', draft: 'k' });
    assert.strictEqual(L().keeps(c, 'c1'), false, 'a reload that did not happen keeps nothing');
  }
});
