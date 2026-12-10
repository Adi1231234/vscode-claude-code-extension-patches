/* The host half of starred sessions, loaded the way the editor loads a host
 * module, with a throwaway LOCALAPPDATA: a panel gets the list when it first
 * speaks and when its page starts again, a star is one change applied to what the file holds now (another
 * window may have written since), and a write from outside reaches every
 * panel without being asked.
 *   node patches/starred-sessions/tests/host.test.js */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ccstar-'));
process.env.LOCALAPPDATA = tmp;
const file = path.join(tmp, 'claude-code-patches', 'starred-sessions.json');
const src = ['file.js', 'star.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'host', f), 'utf8')).join('\n');
vm.compileFunction(src, ['require'])(require);
const host = globalThis.__ccStarHost;

/* A panel: what it was sent, and whether it is gone. */
function panel() {
  const got = [];
  return { got, gone: false, postMessage(m) { if (this.gone) throw new Error('disposed'); got.push(m); return Promise.resolve(true); } };
}
const last = (p) => p.got.at(-1).ids;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const a = panel(), b = panel();

  const init = { type: 'request', requestId: 'r1', request: { type: 'init' } };
  assert.strictEqual(host.handle({ type: 'log' }, a), false, 'the app\'s own messages go on to the app');
  assert.deepStrictEqual(last(a), [], 'a panel gets the list when it first speaks');
  host.handle({ type: 'log' }, b);
  host.handle({ type: 'log' }, a);
  assert.strictEqual(a.got.length, 1, 'and not on every message');
  assert.strictEqual(host.handle(init, a), false, 'a page start goes on to the app');
  assert.strictEqual(a.got.length, 2, 'a panel reloaded in place gets the list again');

  assert.strictEqual(host.handle({ type: '__ccstar', op: 'star', id: 's1', on: true }, a), true);
  assert.deepStrictEqual(last(b), ['s1'], 'every panel is told of a star');
  assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).ids, ['s1'], 'and it is in the file');

  // another window stars s2 while this one still thinks only s1 is starred
  fs.writeFileSync(file, JSON.stringify({ ids: ['s1', 's2'] }));
  await wait(300);
  assert.deepStrictEqual(last(a), ['s1', 's2'], 'a write from outside reaches the panels');
  host.handle({ type: '__ccstar', op: 'star', id: 's3', on: true }, b);
  assert.deepStrictEqual(last(a), ['s1', 's2', 's3'], 'a star keeps what another window added');
  host.handle({ type: '__ccstar', op: 'star', id: 's1', on: false }, b);
  assert.deepStrictEqual(last(a), ['s2', 's3'], 'unstarring takes off that one');

  b.gone = true;
  host.handle({ type: '__ccstar', op: 'star', id: 's4', on: true }, a);
  const before = b.got.length;
  host.handle({ type: '__ccstar', op: 'star', id: 's4', on: false }, a);
  assert.strictEqual(b.got.length, before, 'a closed panel is dropped');

  host.handle({ type: '__ccstar', op: 'get' }, a);
  assert.deepStrictEqual(last(a), ['s2', 's3'], 'a panel can ask');

  fs.writeFileSync(file, 'not json');
  host.handle({ type: '__ccstar', op: 'get' }, a);
  assert.deepStrictEqual(last(a), [], 'an unreadable file is no stars, not an error');

  host.dispose();
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('starred-sessions host: ok');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
