/* A panel reloads and its Claude keeps running.
 *   node patches/live-update/tests/handover.test.js */
const assert = require('assert');
const { advance, fresh, comms, view, io, run } = require('./harness');

const start = (m) => io('c1', { type: 'stream_event', event: { type: m } });
const delta = (t) => io('c1', { type: 'stream_event', event: { type: 'content_block_delta', delta: { text: t } } });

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

run({
  async 'the new page gets the channel id, the draft key, then what it missed'() {
    const { c, status, init } = midTurn();
    globalThis.__ccLiveHand.begin(c, 'c1', 'k1');
    assert.strictEqual(globalThis.__ccLive.keeps(c), true, 'the init sweep is skipped');
    assert.deepStrictEqual(globalThis.__ccLive.reply(c), { channelId: 'c1', draft: 'k1' });
    const later = delta('b'), other = io('c2', { type: 'assistant' });
    c.send(later);
    c.send(other);
    assert.deepStrictEqual(c.out, [other], 'only the kept channel is held');
    assert.strictEqual(globalThis.__ccLive.take(c, { channelId: 'c1', resume: 's1' }), true, 'no process starts');
    const kinds = c.out.slice(1).map((f) => f.message.subtype || f.message.event.type);
    assert.deepStrictEqual(kinds, ['status', 'init', 'message_start', 'content_block_delta', 'content_block_delta']);
    assert.strictEqual(c.out[1], status);
    assert.strictEqual(c.out[2], init);
    assert.strictEqual(c.out[5], later);
    assert.strictEqual(globalThis.__ccLive.keeps(c), false);
  },

  async 'a finished message and a finished turn are not replayed'() {
    const { c } = midTurn();
    c.send(start('message_stop'));
    c.send(io('c1', { type: 'result' }));
    c.out.length = 0;
    globalThis.__ccLiveHand.begin(c, 'c1', 'k');
    globalThis.__ccLive.take(c, { channelId: 'c1' });
    assert.deepStrictEqual(c.out.map((f) => f.message.subtype), ['status']);
  },

  async 'a question still waiting is asked again, an answered one is not'() {
    const { c } = midTurn();
    const ask = { type: 'request', requestId: 'r1', channelId: 'c1' };
    c.send(ask);
    c.send({ type: 'request', requestId: 'r2', channelId: 'c1' });
    c.outstandingRequests.set('r1', {});
    c.out.length = 0;
    globalThis.__ccLiveHand.begin(c, 'c1', 'k');
    globalThis.__ccLive.take(c, { channelId: 'c1' });
    assert.deepStrictEqual(c.out.filter((f) => f.type === 'request'), [ask]);
  },

  async 'a launch on another channel closes the kept one'() {
    const { c } = midTurn();
    globalThis.__ccLiveHand.begin(c, 'c1', 'k');
    assert.strictEqual(globalThis.__ccLive.take(c, { channelId: 'zz' }), false, 'upstream launches as always');
    assert.deepStrictEqual(c.closed, ['c1']);
  },

  async 'a page that never comes back lets go of its channel'() {
    const { c } = midTurn();
    globalThis.__ccLiveHand.begin(c, 'c1', 'k');
    await advance(60000);
    assert.deepStrictEqual(c.closed, ['c1']);
    assert.strictEqual(globalThis.__ccLive.keeps(c), false);
  },

  async 'a panel with no Claude only carries its draft key'() {
    fresh();
    const c = comms();
    globalThis.__ccLiveHand.begin(c, undefined, 'k2');
    assert.strictEqual(globalThis.__ccLive.keeps(c), false);
    assert.deepStrictEqual(globalThis.__ccLive.reply(c), { channelId: undefined, draft: 'k2' });
    assert.strictEqual(globalThis.__ccLive.reply(c), undefined, 'read once');
  },

  async 'the panel answer rebuilds it through panel-restart-button'() {
    const { c } = midTurn();
    const built = [];
    const provider = { __ccReloadWebview: (v, sid) => { built.push(sid); return true; } };
    const v = view(provider, c);
    globalThis.__ccLiveViews.reload(provider, v, c, { sessionId: 's1', channelId: 'c1', draft: 'k' });
    assert.deepStrictEqual(built, ['s1']);
    assert.strictEqual(globalThis.__ccLive.keeps(c), true);
    const never = { __ccReloadWebview: () => false };
    globalThis.__ccLiveViews.reload(never, v, c, { sessionId: 's1', channelId: 'c1', draft: 'k' });
    assert.strictEqual(globalThis.__ccLive.keeps(c), false, 'a reload that did not happen keeps nothing');
  }
});
