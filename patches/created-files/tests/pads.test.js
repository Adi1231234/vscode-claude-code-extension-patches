/* A scratchpad found where the chat's transcript says (host/pads.js).
   node patches/created-files/tests/pads.test.js */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { root, touch, transcript, said, send, opened, open, names, run } = require('./harness');

const OLD = Date.UTC(2026, 9, 1);
/* The environment record the CLI writes, naming the chat's scratchpad. */
const env = (dir) => ({ type: 'attachment', timestamp: new Date(OLD).toISOString(), attachment: { type: 'environment', snapshot: { scratchpadDirectory: dir } } });
const pad = (n) => path.join(root, 'temp', 'claude', 's', String(n), 'scratchpad');
const listed = async (id) => { const { view, data } = await open(id); view.dispose(); return data; };

run({
  async 'a scratchpad whose path does not name the chat is found through its transcript'() {
    touch('temp', 'claude', 's', '101', 'scratchpad', 'probe.mjs');
    transcript('pad-1', [said(OLD), env(pad(101))]);
    assert.deepStrictEqual(names(await listed('pad-1')), ['probe.mjs']);
  },

  async 'a scratchpad named later (the chat resumed in a new process) shows at the next look'() {
    touch('temp', 'claude', 's', '102', 'scratchpad', 'first.txt');
    touch('temp', 'claude', 's', '103', 'scratchpad', 'second.txt');
    const file = transcript('pad-2', [said(OLD), env(pad(102))]);
    const { view, data } = await open('pad-2');
    assert.deepStrictEqual(names(data), ['first.txt']);
    fs.appendFileSync(file, JSON.stringify(env(pad(103))) + '\n');
    const next = view.next();   // two scratchpads now: the tree opens with their folders closed
    send(view, { op: 'refresh' });
    assert.deepStrictEqual(names(await opened(view, next)), ['first.txt', 'second.txt']);
    view.dispose();
  },

  async 'a folder named outside the CLI temp folder, or not a scratchpad, is never walked'() {
    touch('elsewhere', 'scratchpad', 'keep.txt');
    touch('temp', 'claude', 's', '104', 'tasks', 'task.output');
    transcript('pad-3', [said(OLD), env(path.join(root, 'elsewhere', 'scratchpad')), env(path.join(root, 'temp', 'claude', 's', '104', 'tasks'))]);
    assert.deepStrictEqual(names(await listed('pad-3')), []);
  }
});
