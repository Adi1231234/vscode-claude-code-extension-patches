/* Upstream's turn-state rules (2.1.332), as published and as this patch leaves
 * them, on the frames a turn with Remote Control on ends with.
 *   node patches/at-rest-metadata/tests/rule.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');
const { tempDir } = require('../../../tools/temp-dir.cjs');

const SAMPLE = path.join(__dirname, 'upstream-2.1.332.js');

/* The patch run for real on a copy of the sample. */
function patchedCopy() {
  const file = path.join(tempDir('at-rest-'), 'extension.js');
  fs.copyFileSync(SAMPLE, file);
  const ps = (f) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
    path.join(__dirname, 'patch-file.ps1'), f], { encoding: 'utf8' });
  return { file, out: ps(file), again: ps(file) };
}

function rules(src) {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(src + ';this.atRest=tBe;this.turnOver=n8;', ctx);
  return ctx;
}

/* What a rule makes of the frames one after another, from `start`. */
const walk = (rule, start, frames, waiting = 0, tasks = 0) =>
  frames.reduce((state, f) => rule(state, f, waiting, tasks), start);

const RESULT = { type: 'result', subtype: 'success', is_error: false };
const CLEAR = { type: 'system', subtype: 'task_summary', detail: null };
const META = ['post_turn_summary', 'task_summary', 'session_metadata'].map((s) => ({ type: 'system', subtype: s }));
const WORK = { type: 'assistant', message: {} };

const { file, out, again } = patchedCopy();
const up = rules(fs.readFileSync(SAMPLE, 'utf8'));
const ours = rules(fs.readFileSync(file, 'utf8'));
let failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   ' + name); }
  catch (e) { failed++; console.log('FAIL ' + name + '\n' + (e && e.stack)); }
}

test('the patch finds its site in the published rule, once', () => {
  assert.match(out, /\[ok\]/);
  assert.match(again, /\[skip\]/);
  assert.strictEqual(fs.readFileSync(file, 'utf8').split('/* AT-REST-METADATA */').length, 2);
});

test('published: the clear after a turn reads as work', () => {
  assert.strictEqual(walk(up.atRest, false, [RESULT]), true);
  assert.strictEqual(walk(up.atRest, false, [RESULT, CLEAR]), false);
  assert.strictEqual(walk(up.turnOver, false, [RESULT, CLEAR]), false);
});

test('patched: a chat stays at rest, and its turn over, after the clear', () => {
  assert.strictEqual(walk(ours.atRest, false, [RESULT, CLEAR]), true);
  assert.strictEqual(walk(ours.turnOver, false, [RESULT, CLEAR]), true);
  for (const m of META) assert.strictEqual(walk(ours.atRest, false, [RESULT, m]), true, m.subtype);
});

test('patched: metadata never ends a turn by itself', () => {
  for (const m of META) assert.strictEqual(walk(ours.atRest, false, [m]), false, m.subtype);
  assert.strictEqual(walk(ours.atRest, false, [RESULT, CLEAR], 1), false, 'a message still waiting');
});

test('patched: everything else as published', () => {
  const frames = [RESULT, WORK, { type: 'system', subtype: 'session_state_changed', state: 'idle' },
    { type: 'prompt_suggestion' }, { type: 'system', subtype: 'status', status: null },
    { ...RESULT, is_error: true }];
  for (const start of [true, false]) for (const f of frames) for (const t of [0, 1]) {
    assert.strictEqual(ours.atRest(start, f, 0, t), up.atRest(start, f, 0, t), JSON.stringify(f));
    assert.strictEqual(ours.turnOver(start, f, 0, t), up.turnOver(start, f, 0, t), JSON.stringify(f));
  }
});

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
